import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { ClaudeAdapter } from './adapters/claude.adapter';
import { GeminiAdapter } from './adapters/gemini.adapter';
import { PerplexityAdapter } from './adapters/perplexity.adapter';

@Module({
  imports: [HttpModule, ConfigModule],
  providers: [ClaudeAdapter, GeminiAdapter, PerplexityAdapter],
  exports: [ClaudeAdapter, GeminiAdapter, PerplexityAdapter],
})
export class InjectionModule {}