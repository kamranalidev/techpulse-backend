import { Controller, Get, Param, Query, Logger } from '@nestjs/common';
import { ArticleService } from './article.service.js';
import {
  ArticleResponseDto,
  SearchResultDto,
} from './dto/article-response.dto.js';

/**
 * ArticleController — REST API endpoints for article access.
 *
 * WHY THIS WAY?
 * - `@Controller('articles')` prefixes all routes with `/articles`.
 *   NestJS decorators declaratively define routing — no manual Express
 *   router setup needed.
 * - `@Get()` / `@Get(':id')` map to HTTP GET methods. NestJS handles
 *   serialization, status codes, and error mapping automatically.
 * - `@Query()` extracts query parameters (pagination, filters).
 * - `@Param()` extracts URL path parameters.
 * - This controller is intentionally thin — it delegates all logic to
 *   ArticleService and only handles HTTP-specific concerns.
 */
@Controller('articles')
export class ArticleController {
  private readonly logger = new Logger(ArticleController.name);

  constructor(private readonly articleService: ArticleService) {}

  /**
   * GET /articles?page=1&limit=20&source=hashnode
   * Paginated article listing with optional source filter.
   */
  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('source') source?: string,
  ): Promise<{
    articles: ArticleResponseDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    return this.articleService.getArticles({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      source,
    });
  }

  /**
   * GET /articles/count
   * Returns total article count — useful for dashboard/health checks.
   */
  @Get('count')
  async count(): Promise<{ count: number }> {
    const count = await this.articleService.getArticleCount();
    return { count };
  }

  /**
   * GET /articles/search?q=kubernetes+security&limit=10
   * Semantic search — finds articles by meaning, not just keywords.
   *
   * WHY GET AND NOT POST?
   * Search is a read-only operation with no side effects, which is
   * semantically a GET. The query is passed as a query parameter.
   */
  @Get('search')
  async search(
    @Query('q') query?: string,
    @Query('limit') limit?: string,
  ): Promise<SearchResultDto[]> {
    if (!query || query.trim().length === 0) {
      return [];
    }

    return this.articleService.semanticSearch(
      query.trim(),
      limit ? parseInt(limit, 10) : 10,
    );
  }

  /**
   * GET /articles/:id
   * Single article by UUID. Returns 404 if not found.
   */
  @Get(':id')
  async findOne(@Param('id') id: string): Promise<ArticleResponseDto> {
    return this.articleService.getArticleById(id);
  }
}
