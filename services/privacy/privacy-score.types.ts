export type SensitivityCategory =
  | 'health'
  | 'political_views'
  | 'relationships'
  | 'religion'
  | 'financial'
  | 'location'
  | 'biometric'
  | 'general';

export type SeverityLevel = 'low' | 'medium' | 'high';

export interface CategoryBreakdown {
  category: SensitivityCategory;
  elementCount: number;
  flaggedCount: number;
  unreviewedCount: number;
  score: number;
  severity: SeverityLevel;
}

export interface Recommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  category: SensitivityCategory | 'general';
  title: string;
  description: string;
  actionType: 'review' | 'delete' | 'redact' | 'disconnect_model' | 'reduce_sharing';
  affectedElementIds?: string[];
  affectedModelIds?: string[];
}

export interface PrivacyScoreResult {
  userId: string;
  score: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  breakdown_by_category: CategoryBreakdown[];
  recommendations: Recommendation[];
  metadata: {
    totalElements: number;
    flaggedElements: number;
    unreviewedElements: number;
    connectedModelCount: number;
    lastCalculatedAt: string;
    profileVersionId: string;
  };
}

export interface ScoringWeights {
  sensitivityCategoryWeights: Record<SensitivityCategory, number>;
  severityMultipliers: Record<SeverityLevel, number>;
  connectedModelPenaltyPerModel: number;
  unreviewedElementPenalty: number;
  maxConnectedModelPenalty: number;
  maxUnreviewedPenalty: number;
}