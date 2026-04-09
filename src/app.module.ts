import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ArticleModule } from './article/article.module.js';
import { ScraperModule } from './scraper/scraper.module.js';
import { appConfig } from './common/config/app.config.js';

/**
 * AppModule — Root module that composes the entire application.
 *
 * WHY THIS WAY?
 * - `ConfigModule.forRoot()` with `isGlobal: true` makes environment
 *   variables available in every module via `ConfigService`. The `load`
 *   option registers our typed config factory.
 * - `ScheduleModule.forRoot()` initializes the cron scheduler engine.
 *   Without this, `@Cron()` decorators in ScraperScheduler won't fire.
 * - Module import order doesn't matter for DI, but we list them in
 *   dependency order for readability:
 *   1. Config (needed by everything)
 *   2. Schedule (needed by ScraperModule)
 *   3. Prisma (needed by ArticleModule)
 *   4. Article (needed by ScraperModule)
 *   5. Scraper (depends on Article)
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    ArticleModule,
    ScraperModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
