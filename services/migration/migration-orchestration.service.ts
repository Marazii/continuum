import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { PerplexityExportParser } from '../extraction/parsers/perplexity-export.parser';
import { PerplexityAdapter } from '../injection/adapters/perplexity.adapter';
import { IExportParser } from '../../shared/interfaces/export-parser.interface';
import { IInjectionAdapter } from '../../shared/interfaces/injection-adapter.interface';
import { LMEFProfile, RawConversationSignals, InjectionResult, SessionConfig } from '../../shared/types/lmef.types';
import { NlpExtractionEngine } from '../extraction/nlp-extraction.engine';

@Injectable()
export class MigrationOrchestrationService implements OnModuleInit {
  private readonly logger = new Logger(MigrationOrchestrationService.name);

  private readonly parserRegistry = new Map<string, IExportParser>();
  private readonly adapterRegistry = new Map<string, IInjectionAdapter>();

  constructor(
    private readonly nlpExtractionEngine: NlpExtractionEngine,
    private readonly perplexityExportParser: PerplexityExportParser,
    private readonly perplexityAdapter: PerplexityAdapter,
  ) {}

  onModuleInit(): void {
    this.registerParsers();
    this.registerAdapters();
    this.logger.log('MigrationOrchestrationService initialized with registered parsers and adapters');
  }

  private registerParsers(): void {
    this.parserRegistry.set('perplexity', this.perplexityExportParser);
    this.logger.log(`Registered parsers: ${Array.from(this.parserRegistry.keys()).join(', ')}`);
  }

  private registerAdapters(): void {
    this.adapterRegistry.set('perplexity', this.perplexityAdapter);
    this.logger.log(`Registered adapters: ${Array.from(this.adapterRegistry.keys()).join(', ')}`);
  }

  getParser(sourceModel: string): IExportParser | undefined {
    return this.parserRegistry.get(sourceModel);
  }

  getAdapter(targetModel: string): IInjectionAdapter | undefined {
    return this.adapterRegistry.get(targetModel);
  }

  getSupportedSources(): string[] {
    return Array.from(this.parserRegistry.keys());
  }

  getSupportedTargets(): string[] {
    return Array.from(this.adapterRegistry.keys());
  }

  isValidSource(sourceModel: string): boolean {
    return this.parserRegistry.has(sourceModel);
  }

  isValidTarget(targetModel: string): boolean {
    return this.adapterRegistry.has(targetModel);
  }

  async migrate(
    sourceModel: string,
    targetModel: string,
    rawExportData: unknown,
    sessionConfig: SessionConfig,
  ): Promise<InjectionResult> {
    this.logger.log(`Starting migration: ${sourceModel} -> ${targetModel}`);

    const parser = this.parserRegistry.get(sourceModel);
    if (!parser) {
      const error = `No parser registered for source model: '${sourceModel}'. Supported sources: ${this.getSupportedSources().join(', ')}`;
      this.logger.error(error);
      return {
        success: false,
        targetModel,
        error,
        errorCode: 400,
      } as InjectionResult;
    }

    const adapter = this.adapterRegistry.get(targetModel);
    if (!adapter) {
      const error = `No adapter registered for target model: '${targetModel}'. Supported targets: ${this.getSupportedTargets().join(', ')}`;
      this.logger.error(error);
      return {
        success: false,
        targetModel,
        error,
        errorCode: 400,
      } as InjectionResult;
    }

    try {
      this.logger.log(`Step 1: Parsing export data from '${sourceModel}'`);
      const rawSignals: RawConversationSignals = await parser.parse(rawExportData);

      this.logger.log(`Step 2: Extracting LMEF profile from signals`);
      const profile: LMEFProfile = await this.nlpExtractionEngine.extractFromSignals(rawSignals);

      this.logger.log(`Step 3: Injecting profile into '${targetModel}'`);
      const result: InjectionResult = await adapter.inject(profile, sessionConfig);

      if (result.success) {
        this.logger.log(`Migration successful: ${sourceModel} -> ${targetModel}`);
      } else {
        this.logger.warn(`Migration injection failed: ${result.error}`);
      }

      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Migration failed: ${message}`, err instanceof Error ? err.stack : undefined);
      return {
        success: false,
        targetModel,
        error: `Migration pipeline error: ${message}`,
        errorCode: 500,
      } as InjectionResult;
    }
  }

  async parseOnly(
    sourceModel: string,
    rawExportData: unknown,
  ): Promise<RawConversationSignals> {
    const parser = this.parserRegistry.get(sourceModel);
    if (!parser) {
      throw new Error(
        `No parser registered for source model: '${sourceModel}'. Supported sources: ${this.getSupportedSources().join(', ')}`,
      );
    }

    this.logger.log(`Parsing export data from '${sourceModel}'`);
    return parser.parse(rawExportData);
  }

  async extractProfileOnly(
    sourceModel: string,
    rawExportData: unknown,
  ): Promise<LMEFProfile> {
    const rawSignals = await this.parseOnly(sourceModel, rawExportData);

    this.logger.log(`Extracting LMEF profile from '${sourceModel}' signals`);
    return this.nlpExtractionEngine.extractFromSignals(rawSignals);
  }
}