import { Module } from '@nestjs/common';
import { ArticleModule } from '../article/article.module.js';
import { ScraperService } from './scraper.service.js';
import { ScraperScheduler } from './scraper.scheduler.js';
import { ScraperController } from './scraper.controller.js';

/**
 * ScraperModule — Feature module for the data ingestion pipeline.
 *
 * WHY THIS WAY?
 * - `imports: [ArticleModule]` gives this module access to ArticleService
 *   and ArticleRepository (exported by ArticleModule). This is NestJS's
 *   explicit dependency declaration — no hidden coupling.
 * - Three providers with distinct responsibilities:
 *   - ScraperService: HTTP fetching + transformation (pure data logic)
 *   - ScraperScheduler: Cron orchestration (timing logic)
 *   - ScraperController: Manual trigger endpoint (HTTP interface)
 * - If we add a Dev.to or Medium scraper later, we add new services
 *   to this module — the scheduler and controller stay unchanged.
 */
@Module({
  imports: [ArticleModule],
  controllers: [ScraperController],
  providers: [ScraperService, ScraperScheduler],
})
export class ScraperModule {}
