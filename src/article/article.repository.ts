import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { Article } from '@prisma/client';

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
}
