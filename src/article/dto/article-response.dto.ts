/**
 * ArticleResponseDto — Serialized article shape returned by the API.
 *
 * WHY THIS WAY?
 * - Controls exactly what the client sees. If we later add internal-only
 *   fields to the Prisma model, they won't leak to the API response.
 * - Using a plain class (not class-validator) because this is output-only.
 *   We could add `class-transformer`'s `@Exclude()` / `@Expose()` later
 *   for more granular control.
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

  constructor(partial: Partial<ArticleResponseDto>) {
    Object.assign(this, partial);
  }
}
