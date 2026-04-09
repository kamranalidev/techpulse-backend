import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

/**
 * PrismaService — Manages the PrismaClient lifecycle within NestJS.
 *
 * WHY THIS WAY?
 * - Prisma 7 removed `datasourceUrl` from PrismaClient constructor.
 *   We must use a driver adapter (`@prisma/adapter-pg` + `pg.Pool`).
 * - `OnModuleInit` ensures the DB connection is verified at startup,
 *   failing fast if the database is unreachable.
 * - `OnModuleDestroy` cleanly disconnects Prisma AND drains the pg pool,
 *   preventing connection leaks during graceful shutdown.
 * - `@Injectable()` marks this class for NestJS dependency injection.
 *   Any service can request `PrismaService` in its constructor.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: pg.Pool;

  constructor(private readonly configService: ConfigService) {
    const databaseUrl = configService.get<string>('DATABASE_URL');

    if (!databaseUrl) {
      throw new Error('DATABASE_URL environment variable is not set');
    }

    const pool = new pg.Pool({ connectionString: databaseUrl });
    const adapter = new PrismaPg(pool);

    super({ adapter });

    this.pool = pool;
  }

  /**
   * Called by NestJS after all modules are initialized.
   * Verifies database connectivity by running a raw query.
   */
  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('✅ Database connection established');
    } catch (error) {
      this.logger.error('❌ Failed to connect to database', error);
      throw error;
    }
  }

  /**
   * Called by NestJS during application shutdown.
   * Disconnects Prisma and drains the underlying pg pool.
   */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
    this.logger.log('Database connection closed');
  }
}
