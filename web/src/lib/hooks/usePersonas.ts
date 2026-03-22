import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface Persona {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  avatar?: string;
  accent_color?: string;
  is_active: boolean;
  preferences?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export function usePersonas() {
  return useQuery<Persona[]>({
    queryKey: ["personas"],
    queryFn: () => api.get("/api/personas"),
  });
}

export function useActivePersona() {
  return useQuery<Persona>({
    queryKey: ["personas", "active"],
    queryFn: () => api.get("/api/personas/active"),
  });
}

export function usePersona(id: string) {
  return useQuery<Persona>({
    queryKey: ["personas", id],
    queryFn: () => api.get(`/api/personas/${id}`),
    enabled: !!id,
  });
}

export function useCreatePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Persona>) => api.post<Persona>("/api/personas", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["personas"] }),
  });
}

export function useUpdatePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<Persona> & { id: string }) =>
      api.put<Persona>(`/api/personas/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["personas"] }),
  });
}

export function useDeletePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/personas/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["personas"] }),
  });
}

export function useSwitchPersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/personas/${id}/switch`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["personas"] });
    },
  });
}
