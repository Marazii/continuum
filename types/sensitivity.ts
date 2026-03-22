export enum SensitivityCategory {
  HEALTH = "health",
  POLITICAL = "political",
  RELATIONSHIPS = "relationships",
  RELIGION = "religion",
  FINANCIAL = "financial",
  NONE = "none",
}

export interface SensitivityFlag {
  category: SensitivityCategory;
  confidence: number;
  reasoning: string;
  flagged_at: string;
}

export interface SensitivityFlagResult {
  element_id: string;
  element_path: string;
  element_value: string;
  is_sensitive: boolean;
  flags: SensitivityFlag[];
}

export interface ScanSensitivityRequest {
  profile_id: string;
  force_rescan?: boolean;
}

export interface ScanSensitivityResponse {
  profile_id: string;
  scanned_at: string;
  total_elements_scanned: number;
  flagged_count: number;
  results: SensitivityFlagResult[];
}