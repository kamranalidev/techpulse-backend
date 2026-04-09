import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ArticleRepository } from './article.repository.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleResponseDto } from './dto/article-response.dto.js';

/**
 * ArticleService — Business logic layer for articles.
 *
 * WHY THIS WAY?
 * - Sits between Controller and Repository. Currently a thin pass-through,
 *   but this is intentional: when the AI processing layer is added later,
 *   enrichment logic (sentiment analysis, topic classification, summarization)
 *   will live HERE — not in the repository or controller.
 * - The Controller handles HTTP concerns (request/response, status codes).
 * - The Service handles business rules (validation, transformation, orchestration).
 * - The Repository handles data access (Prisma queries).
 * - This 3-layer separation is the standard NestJS architecture for scalable apps.
 */
@Injectable()
export class ArticleService {
  private readonly logger = new Logger(ArticleService.name);

  constructor(private readonly articleRepository: ArticleRepository) {}

  /**
   * Save a batch of articles from the scraper.
   */
  async saveScrapedArticles(
    dtos: CreateArticleDto[],
  ): Promise<{ created: number; failed: number }> {
    this.logger.log(`Processing batch of ${dtos.length} articles`);
    const result = await this.articleRepository.upsertMany(dtos);
    this.logger.log(
      `Batch complete: ${result.created} saved, ${result.failed} failed`,
    );
    return result;
  }

  /**
   * Get paginated articles for the API.
   */
  async getArticles(options: {
    page?: number;
    limit?: number;
    source?: string;
  }): Promise<{
    articles: ArticleResponseDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    const { articles, total } = await this.articleRepository.findAll({
      page,
      limit,
      source: options.source,
    });

    return {
      articles: articles.map((a) => new ArticleResponseDto(a)),
      total,
      page,
      limit,
    };
  }

  /**
   * Get a single article by ID.
   * Throws NotFoundException if not found — NestJS maps this to HTTP 404.
   */
  async getArticleById(id: string): Promise<ArticleResponseDto> {
    const article = await this.articleRepository.findById(id);

    if (!article) {
      throw new NotFoundException(`Article with ID "${id}" not found`);
    }

    return new ArticleResponseDto(article);
  }

  /**
   * Get total article count.
   */
  async getArticleCount(): Promise<number> {
    return this.articleRepository.count();
  }
}
