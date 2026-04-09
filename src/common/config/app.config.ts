/**
 * App Configuration — Centralized, typed environment variable access.
 *
 * WHY THIS WAY?
 * - `registerAs('app', ...)` creates a namespaced config object accessed
 *   via `configService.get('app.hashnodeApiUrl')`. This avoids raw string
 *   lookups scattered across the codebase.
 * - Default values ensure the app runs with sensible settings even if
 *   the .env file is incomplete.
 * - This is loaded by `ConfigModule.forRoot()` in AppModule via the
 *   `load` option, making it available everywhere via `ConfigService`.
 */
export const appConfig = () => ({
  app: {
    port: parseInt(process.env['PORT'] ?? '3000', 10),
    databaseUrl: process.env['DATABASE_URL'],
  },
  hashnode: {
    apiUrl: process.env['HASHNODE_API_URL'] ?? 'https://gql.hashnode.com',
  },
  scraper: {
    cron: process.env['SCRAPER_CRON'] ?? '0 */2 * * *',
    batchSize: parseInt(process.env['SCRAPER_BATCH_SIZE'] ?? '20', 10),
    maxRetries: 3,
  },
  ai: {
    anthropicApiKey: process.env['ANTHROPIC_API_KEY'],
    openaiApiKey: process.env['OPENAI_API_KEY'],
  },
  enrichment: {
    cron: process.env['ENRICHMENT_CRON'] ?? '*/5 * * * *',
    batchSize: parseInt(process.env['ENRICHMENT_BATCH_SIZE'] ?? '5', 10),
  },
});

export type AppConfig = ReturnType<typeof appConfig>;
