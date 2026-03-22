import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface Employee {
  id: string;
  name: string;
  email: string;
  connected_models: string[];
  total_elements: number;
  last_sync?: string;
  risk_score: number;
}

export interface EmployeeList {
  employees: Employee[];
  orgId: string;
  total: number;
}

export function useEmployees() {
  return useQuery<EmployeeList>({
    queryKey: ["enterprise", "employees"],
    queryFn: () => api.get("/api/enterprise/employees"),
  });
}

export function useEmployeeProfile(userId: string) {
  return useQuery({
    queryKey: ["enterprise", "employees", userId, "profile"],
    queryFn: () => api.get(`/api/enterprise/employees/${userId}/profile`),
    enabled: !!userId,
  });
}
