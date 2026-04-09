import { Controller, Post, Logger } from '@nestjs/common';
import { ScraperScheduler } from './scraper.scheduler.js';

/**
 * ScraperController — Manual trigger endpoint for the scraper.
 *
 * WHY THIS WAY?
 * - `POST /scraper/trigger` allows developers to manually trigger a scrape
 *   during development and testing without waiting for the cron schedule.
 * - Using POST (not GET) because this endpoint has side effects — it
 *   creates/updates database records.
 * - In production, this endpoint should be protected with authentication
 *   (e.g., API key guard or admin role check). For now, it's open for
 *   development convenience.
 */
@Controller('scraper')
export class ScraperController {
  private readonly logger = new Logger(ScraperController.name);

  constructor(private readonly scraperScheduler: ScraperScheduler) {}

  /**
   * POST /scraper/trigger
   * Manually triggers the scrape pipeline. Returns the result.
   */
  @Post('trigger')
  async triggerScrape(): Promise<{
    message: string;
    created: number;
    failed: number;
  }> {
    this.logger.log('Manual scrape requested via API');
    return this.scraperScheduler.triggerManualScrape();
  }
}
