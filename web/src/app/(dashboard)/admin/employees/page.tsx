"use client";

import { motion } from "framer-motion";
import { Users } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { EmployeeTable } from "@/components/admin/EmployeeTable";
import { useEmployees } from "@/lib/hooks/useEnterprise";
import { SkeletonTable } from "@/components/ui/Skeleton";

export default function EmployeesPage() {
  const { data, isLoading } = useEmployees();

  const employees = data?.employees?.map((e) => ({
    id: e.id,
    name: e.name,
    email: e.email,
    connectedModels: e.connected_models,
    totalElements: e.total_elements,
    lastSync: e.last_sync ?? "Never",
    riskScore: e.risk_score,
  }));

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-5xl mx-auto space-y-6"
    >
      <motion.div variants={fadeInUp}>
        <div className="flex items-center gap-2 mb-1">
          <Users className="w-5 h-5 text-accent-blue" />
          <h1 className="text-2xl font-bold text-text-primary">Employee Context Inventory</h1>
        </div>
        <p className="text-sm text-text-secondary">
          View and manage AI context data across your organization
        </p>
      </motion.div>

      <motion.div variants={staggerItem}>
        {isLoading ? <SkeletonTable rows={5} /> : <EmployeeTable employees={employees} />}
      </motion.div>
    </motion.div>
  );
}
