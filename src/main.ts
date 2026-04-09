import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module.js';

/**
 * Bootstrap — Application entry point.
 *
 * WHY THIS WAY?
 * - `ValidationPipe` is applied globally so ALL incoming request bodies
 *   are automatically validated against their DTO decorators. No need
 *   to add `@UsePipes()` on every controller method.
 * - `whitelist: true` strips unknown properties from the request body,
 *   preventing mass-assignment attacks.
 * - `transform: true` auto-transforms payloads into DTO class instances,
 *   enabling class-validator's decorator-based validation.
 * - `enableShutdownHooks()` ensures NestJS lifecycle hooks (like
 *   PrismaService.onModuleDestroy) are called during SIGTERM/SIGINT,
 *   enabling graceful shutdown with proper DB disconnection.
 */
async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Global validation pipe — enforces DTO rules on all endpoints
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Enable graceful shutdown for lifecycle hooks
  app.enableShutdownHooks();

  const port = process.env['PORT'] ?? 3000;
  await app.listen(port);
  logger.log(`🚀 TechPulse API running on http://localhost:${port}`);
}
bootstrap();
