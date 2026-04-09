import { Controller, Post, Logger } from '@nestjs/common';
import { EnrichmentService } from './enrichment.service.js';

/**
 * EnrichmentController — Manual trigger endpoint for the AI enrichment worker.
 *
 * WHY THIS WAY?
 * - `POST /enrichment/trigger` lets you manually kick off AI processing
 *   during development without waiting for the cron schedule.
 * - Using POST because this has side effects (calls AI APIs, writes to DB).
 * - In production, this should be protected with authentication.
 */
@Controller('enrichment')
export class EnrichmentController {
  private readonly logger = new Logger(EnrichmentController.name);

  constructor(private readonly enrichmentService: EnrichmentService) {}

  /**
   * POST /enrichment/trigger
   * Manually triggers the AI enrichment pipeline.
   */
  @Post('trigger')
  async triggerEnrichment(): Promise<{
    message: string;
    processed: number;
    failed: number;
    skipped: number;
  }> {
    this.logger.log('Manual enrichment requested via API');
    return this.enrichmentService.triggerManualEnrichment();
  }
}
