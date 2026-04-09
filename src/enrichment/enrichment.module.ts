import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { ArticleModule } from '../article/article.module.js';
import { EnrichmentService } from './enrichment.service.js';
import { EnrichmentController } from './enrichment.controller.js';

/**
 * EnrichmentModule — Feature module for the AI enrichment pipeline.
 *
 * WHY THIS WAY?
 * - `imports: [AiModule]` provides access to AiService (Anthropic + OpenAI).
 * - `imports: [ArticleModule]` provides access to ArticleRepository
 *   for reading unprocessed articles and saving enrichment results.
 * - The module is intentionally separate from both ScraperModule and
 *   ArticleModule. Scraping, enrichment, and CRUD are three distinct
 *   concerns that change for different reasons.
 * - This could be extracted into a standalone worker microservice later.
 */
@Module({
  imports: [AiModule, ArticleModule],
  controllers: [EnrichmentController],
  providers: [EnrichmentService],
})
export class EnrichmentModule {}
