import { Module } from '@nestjs/common';
import { PerplexityExportParser } from './parsers/perplexity-export.parser';

@Module({
  providers: [PerplexityExportParser],
  exports: [PerplexityExportParser],
})
export class ExtractionModule {}