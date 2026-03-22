export interface BaselineFeatureVector {
  // Interaction frequency features
  avgDailyInteractions: number;
  stdDailyInteractions: number;
  peakHourOfDay: number;
  activeDaysPerWeek: number;

  // Model usage features
  modelUsageDistribution: Record<string, number>;
  primaryModel: string;

  // Topic/domain features
  topicDistribution: Record<string, number>;
  topTopics: string[];
  topicEntropy: number;

  // Tone/communication style features
  avgSentimentScore: number;
  stdSentimentScore: number;
  formalityScore: number;
  avgPromptLengthTokens: number;
  stdPromptLengthTokens: number;

  // Window metadata
  windowDays: number;
  observationCount: number;
}

export interface BaselineSummary {
  userId: string;
  orgId: string;
  computedAt: string;
  periodStart: string;
  periodEnd: string;
  activityDays: number;
  primaryModel: string;
  topTopics: string[];
  avgDailyInteractions: number;
  peakHourOfDay: number;
  activeDaysPerWeek: number;
  avgSentimentScore: number;
  formalityScore: number;
  avgPromptLengthTokens: number;
  topicEntropy: number;
  modelBreakdown: Array<{ model: string; percentage: number }>;
  topicBreakdown: Array<{ topic: string; percentage: number }>;
  qualityNote: string;
}

export interface ActivityRecord {
  userId: string;
  orgId: string;
  timestamp: Date;
  modelId: string;
  topicLabels: string[];
  sentimentScore: number;
  formalityScore: number;
  promptLengthTokens: number;
  hourOfDay: number;
}

export interface BaselineComputeOptions {
  windowDays?: number;
  minActivityDays?: number;
}

export interface BaselineRecord {
  id: string;
  userId: string;
  orgId: string;
  computedAt: Date;
  periodStart: Date;
  periodEnd: Date;
  activityDays: number;
  featureVector: BaselineFeatureVector;
  summary: BaselineSummary;
  isCurrent: boolean;
  createdAt: Date;
}