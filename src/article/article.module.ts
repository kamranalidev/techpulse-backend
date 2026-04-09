import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { ArticleRepository } from './article.repository.js';
import { ArticleService } from './article.service.js';
import { ArticleController } from './article.controller.js';

/**
 * ArticleModule — Feature module for article management.
 *
 * WHY THIS WAY?
 * - `imports: [AiModule]` gives ArticleService access to AiService
 *   for semantic search (embedding the search query).
 * - `exports: [ArticleRepository, ArticleService]` allows the
 *   ScraperModule and EnrichmentModule to use these providers.
 */
@Module({
  imports: [AiModule],
  controllers: [ArticleController],
  providers: [ArticleRepository, ArticleService],
  exports: [ArticleRepository, ArticleService],
})
export class ArticleModule {}
