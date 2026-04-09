import { Module } from '@nestjs/common';
import { ArticleRepository } from './article.repository.js';
import { ArticleService } from './article.service.js';
import { ArticleController } from './article.controller.js';

/**
 * ArticleModule — Feature module for article management.
 *
 * WHY THIS WAY?
 * - `@Module()` encapsulates all article-related providers (Repository,
 *   Service) and controllers into a cohesive unit.
 * - `exports: [ArticleRepository, ArticleService]` allows the ScraperModule
 *   to import and use these providers without tight coupling.
 * - The Repository is NOT a controller concern — it's exported for
 *   cross-module use (e.g., ScraperModule saving ingested articles).
 * - This modular approach means ArticleModule can be independently
 *   tested, refactored, or even extracted into a microservice later.
 */
@Module({
  controllers: [ArticleController],
  providers: [ArticleRepository, ArticleService],
  exports: [ArticleRepository, ArticleService],
})
export class ArticleModule {}
