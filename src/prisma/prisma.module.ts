import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/**
 * PrismaModule — Global module that provides PrismaService to the entire app.
 *
 * WHY THIS WAY?
 * - `@Global()` makes PrismaService available in ALL modules without
 *   explicit imports. This is the standard NestJS pattern for cross-cutting
 *   concerns like database access.
 * - Without `@Global()`, every feature module (ArticleModule, ScraperModule)
 *   would need `imports: [PrismaModule]` — unnecessary boilerplate.
 * - The module is imported ONCE in AppModule, and the DI container handles
 *   the rest. PrismaService is a singleton by default in NestJS.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
