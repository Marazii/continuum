import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface ModelConnection {
  id: string;
  model: string;
  display_name: string;
  connection_method: string;
  api_key_last4: string;
  status: string;
  elements_synced: number;
  last_sync_at: string | null;
  created_at: string;
}

interface ModelsResponse {
  connections: ModelConnection[];
}

export function useConnectedModels() {
  return useQuery<ModelsResponse>({
    queryKey: ["models"],
    queryFn: () => api.get("/api/models"),
  });
}
