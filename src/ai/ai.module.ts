import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';

/**
 * AiModule — Feature module for AI provider integrations.
 *
 * WHY THIS WAY?
 * - Encapsulates AI dependencies (Anthropic, OpenAI) in a single module.
 * - `exports: [AiService]` allows EnrichmentModule and ArticleModule
 *   to import and use AiService without direct coupling to AI SDKs.
 * - If we later add a different provider (e.g., Gemini for embeddings),
 *   only this module and AiService change — consumers stay untouched.
 */
@Module({
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
