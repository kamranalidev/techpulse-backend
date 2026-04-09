import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

/**
 * AiService — Unified wrapper for AI provider SDKs.
 *
 * WHY THIS WAY?
 * - Encapsulates both Anthropic (summarization) and OpenAI (embeddings)
 *   behind a single injectable service. Consumers don't need to know
 *   which provider handles what.
 * - Each method returns `null` on failure instead of throwing. This is
 *   intentional: a failed AI call should NOT prevent the article from
 *   being saved. The enrichment worker will retry later.
 * - `@Injectable()` makes this available via NestJS DI. The service is
 *   a singleton by default — one Anthropic client, one OpenAI client
 *   for the entire app lifetime.
 *
 * 💡 SUMMARY vs EMBEDDING — Why Two Different AI Providers?
 *
 * SUMMARY (Anthropic Claude):
 *   A human-readable condensation of the article. Think of it as a
 *   smart editor reading a 2000-word article and writing a 2-sentence
 *   executive briefing. It's GENERATIVE — the model creates new text.
 *   Use case: Display to users, feed to other AI agents, email digests.
 *
 * EMBEDDING (OpenAI text-embedding-3-small):
 *   A mathematical representation of the article's meaning as a vector
 *   of 1536 floating-point numbers. It's REPRESENTATIONAL — the model
 *   converts meaning into coordinates in a high-dimensional space.
 *   Articles about similar topics will have vectors that are "close"
 *   (small cosine distance). Use case: Semantic search, recommendations,
 *   clustering, duplicate detection.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly anthropic: Anthropic | null;
  private readonly openai: OpenAI | null;

  constructor(private readonly configService: ConfigService) {
    // Initialize Anthropic client (for summarization)
    const anthropicKey = this.configService.get<string>('ANTHROPIC_API_KEY');
    if (anthropicKey && !anthropicKey.includes('your-key-here')) {
      this.anthropic = new Anthropic({ apiKey: anthropicKey });
      this.logger.log('✅ Anthropic client initialized');
    } else {
      this.anthropic = null;
      this.logger.warn(
        '⚠️ ANTHROPIC_API_KEY not set — summarization will be skipped',
      );
    }

    // Initialize OpenAI client (for embeddings)
    const openaiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (openaiKey && !openaiKey.includes('your-key-here')) {
      this.openai = new OpenAI({ apiKey: openaiKey });
      this.logger.log('✅ OpenAI client initialized');
    } else {
      this.openai = null;
      this.logger.warn(
        '⚠️ OPENAI_API_KEY not set — embedding generation will be skipped',
      );
    }
  }

  /**
   * Summarize an article using Anthropic Claude.
   *
   * WHY CLAUDE FOR SUMMARIES?
   * - Claude excels at following nuanced instructions (tone, length, format)
   * - claude-sonnet-4-20250514 is cost-effective for short summarization tasks
   * - max_tokens=300 keeps summaries concise and API costs low (~$0.003/article)
   *
   * @returns The summary text, or null if the call fails
   */
  async summarizeArticle(
    title: string,
    brief: string,
  ): Promise<string | null> {
    if (!this.anthropic) {
      this.logger.debug('Anthropic client not available — skipping summary');
      return null;
    }

    try {
      const response = await this.anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 300,
        system:
          'You are a senior tech intelligence analyst at a venture capital firm. ' +
          'Your job is to summarize tech articles into clear, actionable intelligence. ' +
          'Write exactly 2-3 sentences. Focus on: what the technology does, why it matters, ' +
          'and who should care. Be specific, avoid filler words. Do not use markdown.',
        messages: [
          {
            role: 'user',
            content: `Summarize this tech article:\n\nTitle: ${title}\n\nContent: ${brief}`,
          },
        ],
      });

      // Extract text from the response content blocks
      const textBlock = response.content.find(
        (block) => block.type === 'text',
      );
      const summary = textBlock?.text ?? null;

      if (summary) {
        this.logger.debug(
          `Summary generated (${response.usage.input_tokens} in, ${response.usage.output_tokens} out tokens)`,
        );
      }

      return summary;
    } catch (error) {
      this.logger.error(
        `Summarization failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return null;
    }
  }

  /**
   * Generate a semantic embedding for text using OpenAI.
   *
   * WHY OPENAI FOR EMBEDDINGS?
   * - text-embedding-3-small produces 1536-dimensional vectors
   * - It's fast, cheap ($0.02 per 1M tokens), and has strong semantic quality
   * - OpenAI's embedding models are the industry standard for vector search
   *
   * WHY EMBED (title + summary) INSTEAD OF THE FULL ARTICLE?
   * - The title captures the topic; the summary captures the key points
   * - Together they provide a dense, high-signal representation
   * - Embedding full articles would increase costs and noise without
   *   proportional quality improvement for search
   *
   * @returns Array of 1536 floats, or null if the call fails
   */
  async generateEmbedding(text: string): Promise<number[] | null> {
    if (!this.openai) {
      this.logger.debug('OpenAI client not available — skipping embedding');
      return null;
    }

    try {
      const response = await this.openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: text,
        encoding_format: 'float',
      });

      const embedding = response.data[0]?.embedding ?? null;

      if (embedding) {
        this.logger.debug(
          `Embedding generated (${embedding.length} dimensions, ${response.usage.total_tokens} tokens)`,
        );
      }

      return embedding;
    } catch (error) {
      this.logger.error(
        `Embedding generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return null;
    }
  }

  /**
   * Check if AI services are available.
   */
  getStatus(): {
    anthropic: boolean;
    openai: boolean;
  } {
    return {
      anthropic: this.anthropic !== null,
      openai: this.openai !== null,
    };
  }
}
