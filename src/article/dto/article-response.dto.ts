/**
 * ArticleResponseDto — Serialized article shape returned by the API.
 *
 * WHY THIS WAY?
 * - Controls exactly what the client sees. If we later add internal-only
 *   fields to the Prisma model, they won't leak to the API response.
 * - The `summary` and `processedAt` fields are included to show AI
 *   enrichment status. `embedding` is intentionally EXCLUDED — it's a
 *   1536-float array that's useless to display and expensive to serialize.
 */
export class ArticleResponseDto {
  id: string;
  externalId: string;
  title: string;
  slug: string;
  brief: string;
  url: string;
  coverImage: string | null;
  author: string;
  source: string;
  publishedAt: Date;
  scrapedAt: Date;
  tags: string[];
  summary: string | null;
  processedAt: Date | null;

  constructor(partial: Partial<ArticleResponseDto>) {
    Object.assign(this, partial);
  }
}

/**
 * SearchResultDto — Article with similarity score from semantic search.
 */
export class SearchResultDto extends ArticleResponseDto {
  similarity: number;

  constructor(partial: Partial<SearchResultDto>) {
    super(partial);
    this.similarity = partial.similarity ?? 0;
  }
}
