import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface TimelineEntry {
  id: string;
  action: string;
  model?: string;
  element_preview?: string;
  timestamp: string;
  details?: Record<string, unknown>;
}

export interface PrivacyTimeline {
  entries: TimelineEntry[];
  total: number;
  user_id: string;
}

export function usePrivacyTimeline() {
  return useQuery<PrivacyTimeline>({
    queryKey: ["privacy", "timeline"],
    queryFn: () => api.get("/api/privacy/timeline"),
  });
}
