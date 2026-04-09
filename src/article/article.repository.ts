import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { Article, Prisma } from '@prisma/client';

/**
 * ArticleRepository — Data access layer for Article entities.
 *
 * WHY THIS WAY (Repository Pattern)?
 * - Isolates ALL Prisma queries from business logic. The service layer
 *   never touches PrismaClient directly.
 * - If we later swap Prisma for TypeORM, raw SQL, or an external API,
 *   only this file changes. Zero impact on services/controllers.
 * - Makes unit testing trivial: mock ArticleRepository, not PrismaClient.
 * - `@Injectable()` registers this class in NestJS's DI container.
 *
 * WHY RAW SQL FOR VECTOR OPERATIONS?
 * - Prisma's `Unsupported("vector(1536)")` type means the Prisma client
 *   can't generate queries for the embedding column.
 * - We use `$queryRaw` and `$executeRaw` with tagged template literals,
 *   which are SQL-injection safe — Prisma parameterizes values automatically.
 * - This is the official Prisma recommendation for pgvector until native
 *   support ships.
 */
@Injectable()
export class ArticleRepository {
  private readonly logger = new Logger(ArticleRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Upsert a single article — create if new, update if externalId exists.
   * This is the core deduplication mechanism for scraped articles.
   */
  async upsertArticle(dto: CreateArticleDto): Promise<Article> {
    return this.prisma.article.upsert({
      where: { externalId: dto.externalId },
      create: {
        externalId: dto.externalId,
        title: dto.title,
        slug: dto.slug,
        brief: dto.brief,
        url: dto.url,
        coverImage: dto.coverImage ?? null,
        author: dto.author,
        source: dto.source ?? 'hashnode',
        publishedAt: new Date(dto.publishedAt),
        tags: dto.tags ?? [],
      },
      update: {
        title: dto.title,
        brief: dto.brief,
        url: dto.url,
        coverImage: dto.coverImage ?? null,
        tags: dto.tags ?? [],
      },
    });
  }

  /**
   * Batch upsert with fault tolerance.
   * Uses `Promise.allSettled` so a single failed article doesn't
   * abort the entire batch.
   */
  async upsertMany(
    dtos: CreateArticleDto[],
  ): Promise<{ created: number; failed: number }> {
    const results = await Promise.allSettled(
      dtos.map((dto) => this.upsertArticle(dto)),
    );

    let created = 0;
    let failed = 0;

    for (const result of results) {
      if (result.status === 'fulfilled') {
        created++;
      } else {
        failed++;
        this.logger.warn(
          `Failed to upsert article: ${result.reason?.message ?? 'Unknown error'}`,
        );
      }
    }

    return { created, failed };
  }

  /**
   * Paginated article listing with optional filters.
   */
  async findAll(options: {
    page?: number;
    limit?: number;
    source?: string;
  }): Promise<{ articles: Article[]; total: number }> {
    const page = options.page ?? 1;
    const limit = Math.min(options.limit ?? 20, 100); // Cap at 100
    const skip = (page - 1) * limit;

    const where = options.source ? { source: options.source } : {};

    const [articles, total] = await Promise.all([
      this.prisma.article.findMany({
        where,
        skip,
        take: limit,
        orderBy: { publishedAt: 'desc' },
      }),
      this.prisma.article.count({ where }),
    ]);

    return { articles, total };
  }

  /**
   * Find a single article by its internal UUID.
   */
  async findById(id: string): Promise<Article | null> {
    return this.prisma.article.findUnique({ where: { id } });
  }

  /**
   * Find a single article by its external source ID.
   */
  async findByExternalId(externalId: string): Promise<Article | null> {
    return this.prisma.article.findUnique({ where: { externalId } });
  }

  /**
   * Total article count (useful for dashboard/health checks).
   */
  async count(): Promise<number> {
    return this.prisma.article.count();
  }

  // ===================================================================
  // AI ENRICHMENT METHODS (use raw SQL for pgvector operations)
  // ===================================================================

  /**
   * Find articles that haven't been AI-processed yet.
   *
   * WHY `processedAt IS NULL`?
   * A null processedAt means the article was scraped but not enriched.
   * This is more informative than a boolean — we also know WHEN it was
   * processed, useful for re-processing stale articles later.
   */
  async findUnprocessed(limit: number): Promise<Article[]> {
    return this.prisma.article.findMany({
      where: { processedAt: null },
      take: limit,
      orderBy: { scrapedAt: 'asc' }, // Process oldest first (FIFO)
    });
  }

  /**
   * Save AI enrichment results (summary + embedding) for an article.
   *
   * WHY RAW SQL?
   * Prisma can't handle the `vector` type through its standard client.
   * We use `$executeRaw` with tagged template literals which are
   * parameterized and SQL-injection safe.
   *
   * The `::vector` cast tells PostgreSQL to interpret the JSON array
   * as a pgvector vector type.
   */
  async saveEnrichment(
    id: string,
    summary: string | null,
    embedding: number[] | null,
  ): Promise<void> {
    if (embedding) {
      // Full enrichment: summary + embedding + processedAt
      const vectorStr = `[${embedding.join(',')}]`;
      await this.prisma.$executeRaw`
        UPDATE "articles"
        SET "summary" = ${summary},
            "embedding" = ${vectorStr}::vector,
            "processedAt" = NOW()
        WHERE "id" = ${id}
      `;
    } else {
      // Partial enrichment: summary only (no embedding available)
      await this.prisma.$executeRaw`
        UPDATE "articles"
        SET "summary" = ${summary},
            "processedAt" = NOW()
        WHERE "id" = ${id}
      `;
    }
  }

  /**
   * Semantic similarity search using pgvector's cosine distance operator.
   *
   * HOW IT WORKS:
   * 1. The query vector (from the user's search text) is cast to pgvector format
   * 2. The `<=>` operator computes cosine distance (0 = identical, 2 = opposite)
   * 3. We convert distance to similarity: 1 - distance (1 = identical, -1 = opposite)
   * 4. Results are ordered by similarity (highest first)
   * 5. Only articles WITH embeddings are searched (embedding IS NOT NULL)
   *
   * WHY COSINE DISTANCE?
   * Cosine distance measures the angle between vectors, ignoring magnitude.
   * This means a short article and a long article about the same topic will
   * still be "similar" — which is what we want for semantic search.
   */
  async searchSimilar(
    queryEmbedding: number[],
    limit: number = 10,
  ): Promise<Array<Article & { similarity: number }>> {
    const vectorStr = `[${queryEmbedding.join(',')}]`;

    const results = await this.prisma.$queryRaw<
      Array<Article & { similarity: number }>
    >`
      SELECT
        "id", "externalId", "title", "slug", "brief", "url",
        "coverImage", "author", "source", "publishedAt", "scrapedAt",
        "tags", "summary", "processedAt",
        1 - ("embedding" <=> ${vectorStr}::vector) AS "similarity"
      FROM "articles"
      WHERE "embedding" IS NOT NULL
      ORDER BY "embedding" <=> ${vectorStr}::vector
      LIMIT ${limit}
    `;

    return results;
  }
}
