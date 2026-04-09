import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ArticleRepository } from './article.repository.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import {
  ArticleResponseDto,
  SearchResultDto,
} from './dto/article-response.dto.js';
import { AiService } from '../ai/ai.service.js';

/**
 * ArticleService — Business logic layer for articles.
 *
 * WHY THIS WAY?
 * - Sits between Controller and Repository.
 * - The Controller handles HTTP concerns (request/response, status codes).
 * - The Service handles business rules (validation, transformation, orchestration).
 * - The Repository handles data access (Prisma queries).
 * - This 3-layer separation is the standard NestJS architecture for scalable apps.
 *
 * The `semanticSearch` method demonstrates the full AI pipeline in action:
 * user query → embedding → vector similarity → ranked results.
 */
@Injectable()
export class ArticleService {
  private readonly logger = new Logger(ArticleService.name);

  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly aiService: AiService,
  ) {}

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

  /**
   * Semantic search — find articles similar to a text query.
   *
   * HOW IT WORKS:
   * 1. The user's search query ("kubernetes security best practices")
   *    is converted to an embedding vector via OpenAI
   * 2. That vector is compared against all article embeddings in PostgreSQL
   *    using pgvector's cosine distance operator (<=>)
   * 3. The most similar articles are returned, ranked by similarity score
   *
   * WHY THIS IS BETTER THAN KEYWORD SEARCH:
   * - "K8s security" will match articles about "Kubernetes vulnerabilities"
   *   even though they share no exact keywords
   * - Understands synonyms, abbreviations, and conceptual similarity
   * - Works across languages (embeddings are language-agnostic)
   */
  async semanticSearch(
    query: string,
    limit: number = 10,
  ): Promise<SearchResultDto[]> {
    // Step 1: Generate embedding for the search query
    const queryEmbedding = await this.aiService.generateEmbedding(query);

    if (!queryEmbedding) {
      this.logger.warn('Could not generate embedding for search query');
      return [];
    }

    // Step 2: Find similar articles via pgvector
    const results = await this.articleRepository.searchSimilar(
      queryEmbedding,
      limit,
    );

    // Step 3: Map to DTOs
    return results.map((r) => new SearchResultDto(r));
  }
}
