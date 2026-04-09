import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { ScraperService } from './scraper.service.js';
import { ArticleService } from '../article/article.service.js';

/**
 * ScraperScheduler — Cron-driven orchestrator for the ingestion pipeline.
 *
 * WHY THIS WAY?
 * - `@Cron()` from `@nestjs/schedule` provides declarative scheduling.
 *   No manual `setInterval` or external cron daemons needed.
 * - The scheduler is SEPARATE from the ScraperService. This separation
 *   allows ScraperService to be used independently (e.g., manual trigger
 *   via API endpoint) without coupling to the cron schedule.
 * - `try/catch` wraps the entire pipeline. A cron job must NEVER throw —
 *   uncaught exceptions can kill the scheduler process.
 * - The `triggerManualScrape()` method is exposed for the controller
 *   to call during development/testing.
 */
@Injectable()
export class ScraperScheduler {
  private readonly logger = new Logger(ScraperScheduler.name);

  constructor(
    private readonly scraperService: ScraperService,
    private readonly articleService: ArticleService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Scheduled scrape — runs on the configured cron expression.
   * Default: every 2 hours (0 * /2 * * *).
   *
   * @Cron() — NestJS decorator that registers this method with the
   * ScheduleModule's internal cron engine. The expression is evaluated
   * at app startup, and the method is called automatically.
   */
  @Cron(process.env['SCRAPER_CRON'] ?? '0 */2 * * *', {
    name: 'hashnode-scraper',
    timeZone: 'UTC',
  })
  async handleScheduledScrape(): Promise<void> {
    this.logger.log('⏰ Scheduled scrape triggered');
    await this.runScrapeAndSave();
  }

  /**
   * Manual scrape trigger — called by the controller.
   * Returns the result for API response.
   */
  async triggerManualScrape(): Promise<{
    message: string;
    created: number;
    failed: number;
  }> {
    this.logger.log('🔧 Manual scrape triggered via API');
    const result = await this.runScrapeAndSave();
    return {
      message: 'Scrape completed',
      ...result,
    };
  }

  /**
   * Core pipeline: fetch → transform → save.
   * Shared by both scheduled and manual triggers.
   */
  private async runScrapeAndSave(): Promise<{
    created: number;
    failed: number;
  }> {
    try {
      // Step 1: Fetch articles from Hashnode
      const articles = await this.scraperService.scrapeLatest();

      if (articles.length === 0) {
        this.logger.log('No articles fetched — skipping save');
        return { created: 0, failed: 0 };
      }

      // Step 2: Save to database via ArticleService
      const result = await this.articleService.saveScrapedArticles(articles);

      this.logger.log(
        `✅ Scrape pipeline complete: ${result.created} saved, ${result.failed} failed`,
      );

      return result;
    } catch (error) {
      this.logger.error(
        `❌ Scrape pipeline failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return { created: 0, failed: 0 };
    }
  }
}
