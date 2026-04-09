/**
 * Hashnode GraphQL API response type definitions.
 *
 * WHY THIS WAY?
 * - These interfaces mirror the exact shape of Hashnode's GraphQL response.
 *   TypeScript can then enforce type safety from the API response all the
 *   way through to our DTOs — no `any` types, no runtime surprises.
 * - Kept in `common/interfaces` because they're shared between the
 *   ScraperService (which fetches) and any future processors.
 */

/** Root response wrapper from the Hashnode GraphQL API */
export interface HashnodeFeedResponse {
  data: {
    feed: {
      edges: HashnodeEdge[];
      pageInfo: HashnodePageInfo;
    };
  };
}

/** A single edge in the Hashnode feed connection */
export interface HashnodeEdge {
  node: HashnodePost;
}

/** An individual post from the Hashnode feed */
export interface HashnodePost {
  id: string;
  title: string;
  slug: string;
  brief: string;
  url: string;
  publishedAt: string;
  coverImage: HashnodeCoverImage | null;
  author: HashnodeAuthor;
  tags: HashnodeTag[];
}

/** Cover image metadata */
export interface HashnodeCoverImage {
  url: string;
}

/** Author information */
export interface HashnodeAuthor {
  name: string;
  username: string;
}

/** Tag/topic metadata */
export interface HashnodeTag {
  name: string;
  slug: string;
}

/** Pagination cursor info for connection-based pagination */
export interface HashnodePageInfo {
  hasNextPage: boolean;
  endCursor: string;
}
