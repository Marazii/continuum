export enum SensitivityCategory {
  Health = 'health',
  Political = 'political',
  Financial = 'financial',
  Relationships = 'relationships',
  Religious = 'religious',
}

export interface SensitivityFlag {
  id: string;
  element_id: string;
  category: SensitivityCategory;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  auto_detected: boolean;
  acknowledged: boolean;
  acknowledged_at?: string;
  created_at: string;
}

export interface SensitivityRule {
  id: string;
  user_id: string;
  category: SensitivityCategory;
  action: 'flag' | 'redact' | 'block';
  enabled: boolean;
  custom_keywords?: string[];
  created_at: string;
  updated_at: string;
}

export interface SensitivitySummary {
  total_flags: number;
  by_category: Record<SensitivityCategory, number>;
  unacknowledged: number;
  last_scan_at: string;
}
