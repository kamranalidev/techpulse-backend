import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { AiService } from '../ai/ai.service.js';
import { ArticleRepository } from '../article/article.repository.js';

/**
 * EnrichmentService — The AI processing worker.
 *
 * WHY THIS WAY?
 * This is the core "enrichment pipeline" — the bridge between raw scraped
 * data and AI-enhanced intelligence. It runs as a cron job, finding
 * unprocessed articles and enriching them with summaries and embeddings.
 *
 * PIPELINE FLOW:
 * 1. Query DB for articles where processedAt IS NULL (unprocessed)
 * 2. For each article:
 *    a. Call Anthropic Claude → get human-readable summary
 *    b. Call OpenAI → get 1536-dimensional embedding vector
 *    c. Save both back to the DB via raw SQL (pgvector requires it)
 *    d. Mark article as processed (set processedAt = NOW())
 *
 * WHY SEQUENTIAL, NOT PARALLEL?
 * - AI API rate limits apply (especially Anthropic: ~60 RPM on basic plans)
 * - Sequential processing gives us fine-grained error recovery
 * - If article 3 of 5 fails, articles 1-2 are already saved, and 4-5 still run
 * - Cost control: we can stop mid-batch if we detect excessive spending
 *
 * WHY A SEPARATE MODULE?
 * The enrichment pipeline is independent from both scraping and article CRUD.
 * It could run as a separate microservice later (e.g., a worker process
 * pulling from a queue). Keeping it in its own module preserves that option.
 */
@Injectable()
export class EnrichmentService {
  private readonly logger = new Logger(EnrichmentService.name);
  private readonly batchSize: number;
  private isRunning = false;

  constructor(
    private readonly aiService: AiService,
    private readonly articleRepository: ArticleRepository,
    private readonly configService: ConfigService,
  ) {
    this.batchSize =
      this.configService.get<number>('enrichment.batchSize') ?? 5;
  }

  /**
   * Scheduled enrichment — runs on the configured cron expression.
   * Default: every 5 minutes.
   *
   * WHY `isRunning` GUARD?
   * If a batch takes longer than 5 minutes (e.g., slow API responses),
   * we don't want overlapping runs. The mutex flag prevents this.
   */
  @Cron(process.env['ENRICHMENT_CRON'] ?? '*/5 * * * *', {
    name: 'enrichment-worker',
    timeZone: 'UTC',
  })
  async handleScheduledEnrichment(): Promise<void> {
    if (this.isRunning) {
      this.logger.debug('Enrichment already in progress — skipping');
      return;
    }

    await this.runEnrichment();
  }

  /**
   * Manual trigger — called by the controller for development/testing.
   */
  async triggerManualEnrichment(): Promise<{
    message: string;
    processed: number;
    failed: number;
    skipped: number;
  }> {
    this.logger.log('🔧 Manual enrichment triggered via API');
    return this.runEnrichment();
  }

  /**
   * Core enrichment pipeline.
   *
   * For each unprocessed article:
   * 1. Summarize (Anthropic Claude) — creates a 2-3 sentence human summary
   * 2. Embed (OpenAI) — creates a 1536-float vector for semantic search
   * 3. Save both to DB — raw SQL for the vector column
   *
   * The article is marked as "processed" even if one step fails, to prevent
   * infinite retry loops. A future improvement could add a `processingStatus`
   * enum (success/partial/failed) for more granular tracking.
   */
  private async runEnrichment(): Promise<{
    message: string;
    processed: number;
    failed: number;
    skipped: number;
  }> {
    this.isRunning = true;
    let processed = 0;
    let failed = 0;
    let skipped = 0;

    try {
      // Check AI service availability
      const aiStatus = this.aiService.getStatus();
      if (!aiStatus.anthropic && !aiStatus.openai) {
        this.logger.warn(
          '⚠️ No AI services available — skipping enrichment',
        );
        return {
          message: 'No AI services configured',
          processed: 0,
          failed: 0,
          skipped: 0,
        };
      }

      // Step 1: Find unprocessed articles
      const articles =
        await this.articleRepository.findUnprocessed(this.batchSize);

      if (articles.length === 0) {
        this.logger.debug('No unprocessed articles found');
        return {
          message: 'No articles to process',
          processed: 0,
          failed: 0,
          skipped: 0,
        };
      }

      this.logger.log(
        `🧠 Starting enrichment batch: ${articles.length} articles`,
      );

      // Step 2: Process each article sequentially
      for (const article of articles) {
        try {
          this.logger.log(
            `Processing: "${article.title.substring(0, 60)}..."`,
          );

          // Step 2a: Generate summary via Anthropic Claude
          const summary = await this.aiService.summarizeArticle(
            article.title,
            article.brief,
          );

          // Step 2b: Generate embedding via OpenAI
          // We embed (title + summary) for best semantic quality.
          // If summary isn't available, fall back to (title + brief).
          const textToEmbed = summary
            ? `${article.title}\n\n${summary}`
            : `${article.title}\n\n${article.brief}`;
          const embedding =
            await this.aiService.generateEmbedding(textToEmbed);

          // Step 2c: Save enrichment results to DB
          await this.articleRepository.saveEnrichment(
            article.id,
            summary,
            embedding,
          );

          processed++;
          this.logger.log(
            `✅ Enriched: "${article.title.substring(0, 40)}..." ` +
              `[summary: ${summary ? 'yes' : 'no'}, embedding: ${embedding ? 'yes' : 'no'}]`,
          );
        } catch (error) {
          failed++;
          this.logger.error(
            `❌ Failed to enrich "${article.title.substring(0, 40)}...": ` +
              `${error instanceof Error ? error.message : 'Unknown error'}`,
          );

          // Mark as processed anyway to prevent infinite retry loops
          try {
            await this.articleRepository.saveEnrichment(
              article.id,
              null,
              null,
            );
            skipped++;
          } catch {
            // If even the fallback save fails, just log and continue
            this.logger.error(`Could not mark article ${article.id} as processed`);
          }
        }
      }

      const summary = `Enrichment complete: ${processed} processed, ${failed} failed, ${skipped} skipped`;
      this.logger.log(`🏁 ${summary}`);

      return { message: summary, processed, failed, skipped };
    } catch (error) {
      this.logger.error(
        `❌ Enrichment pipeline error: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return { message: 'Enrichment failed', processed, failed, skipped };
    } finally {
      this.isRunning = false;
    }
  }
}
