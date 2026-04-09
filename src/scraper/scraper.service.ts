import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CreateArticleDto } from '../article/dto/create-article.dto.js';
import type {
  HashnodeFeedResponse,
  HashnodePost,
} from '../common/interfaces/hashnode.interfaces.js';

/**
 * ScraperService — Fetches articles from the Hashnode GraphQL API.
 *
 * WHY THIS WAY?
 * - Uses native `fetch` (Node 20+ stable) instead of Axios or
 *   graphql-request. For a single GraphQL endpoint, a simple POST
 *   is lighter than adding a dependency.
 * - Exponential backoff for rate limiting (429 responses). Hashnode
 *   rate-limits aggressive scrapers — backing off exponentially
 *   (2^attempt * 1000ms) is the industry standard.
 * - All errors are caught and logged, never re-thrown. A scrape
 *   failure should NEVER crash the scheduler or the app.
 * - Deduplication is NOT handled here — that's the repository's
 *   responsibility via upsert. This keeps the scraper focused on
 *   one thing: fetching and transforming data.
 */
@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);
  private readonly apiUrl: string;
  private readonly batchSize: number;
  private readonly maxRetries: number;

  constructor(private readonly configService: ConfigService) {
    this.apiUrl =
      this.configService.get<string>('hashnode.apiUrl') ??
      'https://gql.hashnode.com';
    this.batchSize =
      this.configService.get<number>('scraper.batchSize') ?? 20;
    this.maxRetries =
      this.configService.get<number>('scraper.maxRetries') ?? 3;
  }

  /**
   * The GraphQL query to fetch the global tech feed from Hashnode.
   * Uses the `feed` query with `RECENT` filter for latest articles.
   */
  private readonly FEED_QUERY = `
    query GetRecentFeed($first: Int!, $after: String) {
      feed(first: $first, after: $after, filter: { type: RECENT }) {
        edges {
          node {
            id
            title
            slug
            brief
            url
            publishedAt
            coverImage {
              url
            }
            author {
              name
              username
            }
            tags {
              name
              slug
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  /**
   * Main entry point — fetches latest articles from Hashnode.
   * Returns transformed DTOs ready for persistence.
   */
  async scrapeLatest(): Promise<CreateArticleDto[]> {
    this.logger.log(
      `Starting scrape: fetching ${this.batchSize} articles from Hashnode`,
    );

    try {
      const response = await this.fetchWithRetry(this.FEED_QUERY, {
        first: this.batchSize,
      });

      if (!response?.data?.feed?.edges) {
        this.logger.warn('Hashnode returned empty or invalid response');
        return [];
      }

      const posts = response.data.feed.edges.map((edge) => edge.node);
      const dtos = posts.map((post) => this.transformToDto(post));

      this.logger.log(
        `Scrape complete: ${dtos.length} articles fetched from Hashnode`,
      );

      return dtos;
    } catch (error) {
      this.logger.error(
        `Scrape failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return [];
    }
  }

  /**
   * Executes a GraphQL query with exponential backoff retry logic.
   *
   * WHY EXPONENTIAL BACKOFF?
   * - Linear retry (same delay each time) hammers the API during outages.
   * - Exponential backoff (1s, 2s, 4s) gives the API time to recover.
   * - Jitter (random offset) prevents thundering herd when multiple
   *   instances retry simultaneously.
   */
  private async fetchWithRetry(
    query: string,
    variables: Record<string, unknown>,
    attempt = 0,
  ): Promise<HashnodeFeedResponse> {
    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, variables }),
      });

      // Handle rate limiting
      if (response.status === 429) {
        if (attempt >= this.maxRetries) {
          throw new Error(
            `Rate limited after ${this.maxRetries} retries`,
          );
        }
        const delay = Math.pow(2, attempt) * 1000 + Math.random() * 500;
        this.logger.warn(
          `Rate limited by Hashnode. Retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${this.maxRetries})`,
        );
        await this.sleep(delay);
        return this.fetchWithRetry(query, variables, attempt + 1);
      }

      if (!response.ok) {
        throw new Error(
          `Hashnode API returned ${response.status}: ${response.statusText}`,
        );
      }

      const data = (await response.json()) as HashnodeFeedResponse;
      return data;
    } catch (error) {
      // Network errors (DNS, timeout, etc.) — retry with backoff
      if (
        attempt < this.maxRetries &&
        error instanceof TypeError &&
        error.message.includes('fetch')
      ) {
        const delay = Math.pow(2, attempt) * 1000;
        this.logger.warn(
          `Network error. Retrying in ${delay}ms (attempt ${attempt + 1}/${this.maxRetries})`,
        );
        await this.sleep(delay);
        return this.fetchWithRetry(query, variables, attempt + 1);
      }
      throw error;
    }
  }

  /**
   * Transforms a Hashnode post into our internal DTO format.
   * This mapping layer isolates our domain model from the external API shape.
   */
  private transformToDto(post: HashnodePost): CreateArticleDto {
    const dto = new CreateArticleDto();
    dto.externalId = post.id;
    dto.title = post.title;
    dto.slug = post.slug;
    dto.brief = post.brief ?? '';
    dto.url = post.url;
    dto.coverImage = post.coverImage?.url ?? undefined;
    dto.author = post.author?.name ?? 'Unknown';
    dto.source = 'hashnode';
    dto.publishedAt = post.publishedAt;
    dto.tags = post.tags?.map((t) => t.name) ?? [];
    return dto;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
