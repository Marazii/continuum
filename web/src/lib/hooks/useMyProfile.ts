import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { LMEFDimension } from "@/lib/types/lmef";

export interface ProfileElement {
  id: string;
  dimension: string;
  key: string;
  value: string;
  category: string;
  source: string;
}

export interface MyProfileResponse {
  profile: {
    id: string;
    user_id: string;
    schema_version: string;
    version: number;
    factual_profile: Record<string, unknown>;
    reasoning_style: Record<string, unknown>;
    communication_profile: Record<string, unknown>;
    knowledge_graph: Record<string, unknown>;
    emotional_fingerprint: Record<string, unknown>;
    created_at: string;
    updated_at: string;
  } | null;
  elements: ProfileElement[];
  counts: Record<LMEFDimension, number>;
  totalElements: number;
}

export function useMyProfile() {
  return useQuery<MyProfileResponse>({
    queryKey: ["profile", "me"],
    queryFn: () => api.get("/api/profile/me"),
  });
}
