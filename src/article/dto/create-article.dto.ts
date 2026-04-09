import {
  IsString,
  IsUrl,
  IsOptional,
  IsDateString,
  IsArray,
} from 'class-validator';

/**
 * CreateArticleDto — Validates incoming article data before persistence.
 *
 * WHY THIS WAY?
 * - `class-validator` decorators enforce shape at runtime via NestJS's
 *   global ValidationPipe. Invalid payloads are rejected with descriptive
 *   errors BEFORE hitting the database layer.
 * - This DTO is used both by the ScraperService (transforming API responses)
 *   and potentially by future manual article creation endpoints.
 * - `@IsOptional()` on coverImage/tags matches the Prisma schema nullability.
 */
export class CreateArticleDto {
  @IsString()
  externalId: string;

  @IsString()
  title: string;

  @IsString()
  slug: string;

  @IsString()
  brief: string;

  @IsUrl()
  url: string;

  @IsOptional()
  @IsUrl()
  coverImage?: string;

  @IsString()
  author: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsDateString()
  publishedAt: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
