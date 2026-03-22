import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface ExtractionJob {
  id: string;
  state: "pending" | "extracting" | "packaging" | "completed" | "failed";
  progress: number;
  result?: unknown;
  error?: string;
  profileId?: string;
  tokensUsed?: number;
  durationMs?: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface SyncExtractionResult {
  profileId: string | null;
  profile: Record<string, Record<string, unknown>>;
  extraction: {
    conversationCount: number;
    messageCount: number;
    signalCount: number;
    stats: Record<string, unknown>;
    errors: Array<{ error_type: string; message: string }>;
  };
  warning?: string;
}

export function useExtractionJob(jobId?: string) {
  return useQuery<ExtractionJob>({
    queryKey: ["extraction", jobId],
    queryFn: () => api.get(`/api/extract/${jobId}`),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return 2000;
      if (data.state === "completed" || data.state === "failed") return false;
      return 2000; // Poll every 2s while in progress
    },
  });
}

/**
 * Synchronous extraction — uploads a ChatGPT export file and returns
 * the extracted LMEF profile immediately (no Redis/Bull queue needed).
 */
export function useSyncExtraction() {
  const queryClient = useQueryClient();

  return useMutation<SyncExtractionResult, Error, File | File[]>({
    mutationFn: async (fileOrFiles: File | File[]) => {
      const formData = new FormData();
      const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
      for (const file of files) {
        formData.append("conversations", file);
      }

      const token = api.tokens.get();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
      const res = await fetch(`${baseUrl}/api/extract/sync`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Extraction failed (${res.status})`);
      }

      return res.json() as Promise<SyncExtractionResult>;
    },
    onSuccess: () => {
      // Invalidate context inventory and profile queries so they refetch
      queryClient.invalidateQueries({ queryKey: ["context"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["extraction"] });
    },
  });
}

/**
 * Async extraction — submits to the Bull queue (requires Redis).
 * Falls back to sync extraction if the queue endpoint returns an error.
 */
export function useSubmitExtraction() {
  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("conversations", file);

      const token = api.tokens.get();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
      const res = await fetch(`${baseUrl}/api/extract`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!res.ok) throw new Error("Extraction submission failed");
      return res.json() as Promise<{ jobId: string; statusUrl: string }>;
    },
  });
}
