import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { LMEFProfile } from "@/lib/types/lmef";

export interface ProfileRecord {
  id: string;
  user_id: string;
  version: number;
  factual_profile?: LMEFProfile["factual_profile"];
  reasoning_style?: LMEFProfile["reasoning_style"];
  communication_profile?: LMEFProfile["communication_profile"];
  knowledge_graph?: LMEFProfile["knowledge_graph"];
  emotional_fingerprint?: LMEFProfile["emotional_fingerprint"];
  privacy_metadata?: unknown;
  created_at: string;
  updated_at: string;
}

export function useProfile(id: string) {
  return useQuery<ProfileRecord>({
    queryKey: ["profiles", id],
    queryFn: () => api.get(`/api/lmef/profiles/${id}`),
    enabled: !!id,
  });
}

export function useProfileVersions(id: string) {
  return useQuery({
    queryKey: ["profiles", id, "versions"],
    queryFn: () => api.get(`/api/lmef/profiles/${id}/versions`),
    enabled: !!id,
  });
}
