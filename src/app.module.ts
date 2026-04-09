import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AiModule } from './ai/ai.module.js';
import { ArticleModule } from './article/article.module.js';
import { ScraperModule } from './scraper/scraper.module.js';
import { EnrichmentModule } from './enrichment/enrichment.module.js';
import { appConfig } from './common/config/app.config.js';

/**
 * AppModule — Root module that composes the entire application.
 *
 * WHY THIS WAY?
 * - `ConfigModule.forRoot()` with `isGlobal: true` makes environment
 *   variables available in every module via `ConfigService`.
 * - `ScheduleModule.forRoot()` initializes the cron scheduler engine
 *   for both ScraperScheduler and EnrichmentService.
 * - Module dependency order (logical, not required by DI):
 *   1. Config (needed by everything)
 *   2. Schedule (needed by Scraper + Enrichment)
 *   3. Prisma (needed by Article)
 *   4. AI (needed by Article + Enrichment)
 *   5. Article (needed by Scraper + Enrichment)
 *   6. Scraper (data ingestion pipeline)
 *   7. Enrichment (AI processing pipeline)
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AiModule,
    ArticleModule,
    ScraperModule,
    EnrichmentModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
