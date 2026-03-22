import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface ContextElement {
  id: string;
  dimension: string;
  category: string;
  key: string;
  value: string;
  source_model: string;
  extracted_at: string;
  sensitivity?: string;
  confidence?: number;
}

export interface ContextInventory {
  elements: ContextElement[];
  total: number;
  profile_id: string;
}

export function useContextInventory(profileId?: string) {
  return useQuery<ContextInventory>({
    queryKey: ["context", "inventory", profileId],
    queryFn: () => api.get(`/api/context/inventory${profileId ? `?profile_id=${profileId}` : ""}`),
    enabled: !!profileId,
  });
}

export function useElementSource(elementId: string) {
  return useQuery({
    queryKey: ["context", "source", elementId],
    queryFn: () => api.get(`/api/context/inventory/${elementId}/source`),
    enabled: !!elementId,
  });
}

export function useEditElement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) =>
      api.put(`/api/context/${id}`, { value }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["context"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useDeleteElement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/context/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["context"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useRedactElement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/context/${id}/redact`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["context"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}
