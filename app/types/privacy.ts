export interface CategoryScore {
  category: string;
  score: number;
  element_count: number;
}

export interface Recommendation {
  id: string;
  severity: "high" | "medium" | "low";
  message: string;
  context_element_id?: string;
  action_url?: string;
}

export interface PrivacyScoreResult {
  score: number;
  computed_at: string;
  category_breakdown: CategoryScore[];
  recommendations: Recommendation[];
}