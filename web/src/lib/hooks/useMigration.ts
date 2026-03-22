import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { AIModel } from "@/lib/types/models";

export interface RelaySession {
  id: string;
  source_model: string;
  target_model: string;
  status: string;
  snapshot_checksum?: string;
  error_message?: string;
  duration_ms?: number;
  created_at: string;
  completed_at?: string;
}

export interface HandoffRequest {
  sourceModel: AIModel;
  targetModel: AIModel;
  lmefProfile?: unknown;
  personaId?: string;
  sessionMetadata?: Record<string, unknown>;
}

export interface MigrationDiff {
  additions: unknown[];
  modifications: unknown[];
  omissions: unknown[];
}

export function useRelaySessions() {
  return useQuery<{ sessions: RelaySession[] }>({
    queryKey: ["relay", "sessions"],
    queryFn: () => api.get("/api/relay"),
  });
}

export function useRelaySession(id: string) {
  return useQuery<RelaySession>({
    queryKey: ["relay", "sessions", id],
    queryFn: () => api.get(`/api/relay/${id}`),
    enabled: !!id,
  });
}

export function useHandoff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: HandoffRequest) => api.post<RelaySession>("/api/relay/handoff", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["relay"] }),
  });
}

export function useMigrationDiff(sourceProfileId?: string, targetProfileId?: string) {
  return useQuery<MigrationDiff>({
    queryKey: ["migrations", "diff", sourceProfileId, targetProfileId],
    queryFn: () =>
      api.get(`/api/migrations/diff?source=${sourceProfileId}&target=${targetProfileId}`),
    enabled: !!sourceProfileId && !!targetProfileId,
  });
}
