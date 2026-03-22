"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Download, ShieldAlert, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils/cn";

interface Employee {
  id: string;
  name: string;
  email: string;
  connectedModels: string[];
  totalElements: number;
  lastSync: string;
  riskScore: number;
}

interface Props {
  employees?: Employee[];
}

export function EmployeeTable({ employees = [] }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === employees.length) setSelected(new Set());
    else setSelected(new Set(employees.map((e) => e.id)));
  };

  const riskColor = (score: number) =>
    score >= 50 ? "text-error" : score >= 25 ? "text-warning" : "text-success";

  if (employees.length === 0) {
    return (
      <div className="glass rounded-xl p-8 text-center">
        <p className="text-sm text-text-muted">No employees found</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 overflow-x-auto">
      {/* Bulk actions */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-3 glass rounded-xl px-4 py-3"
          >
            <span className="text-sm text-text-secondary">{selected.size} selected</span>
            <Button size="sm" variant="secondary" leftIcon={<Download className="w-3.5 h-3.5" />}>
              Backup
            </Button>
            <Button size="sm" variant="secondary" leftIcon={<ShieldAlert className="w-3.5 h-3.5" />}>
              Revoke Access
            </Button>
            <Button size="sm" variant="secondary" leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Export Report
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="grid grid-cols-[32px_140px_160px_80px_80px_80px_60px] sm:grid-cols-[32px_1fr_1fr_100px_100px_80px_80px] gap-3 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
        <input
          type="checkbox"
          checked={selected.size === employees.length}
          onChange={toggleAll}
          className="rounded border-white/20 bg-white/[0.04]"
        />
        <span>Name</span>
        <span>Email</span>
        <span>Models</span>
        <span>Elements</span>
        <span>Last Sync</span>
        <span>Risk</span>
      </div>

      {/* Rows */}
      {employees.map((emp) => (
        <div key={emp.id}>
          <motion.div
            className={cn(
              "grid grid-cols-[32px_140px_160px_80px_80px_80px_60px] sm:grid-cols-[32px_1fr_1fr_100px_100px_80px_80px] gap-3 items-center px-4 py-3 glass rounded-xl cursor-pointer transition-all",
              selected.has(emp.id) && "border border-accent-blue/20",
            )}
            whileHover={{ y: -1 }}
            onClick={() => setExpandedId(expandedId === emp.id ? null : emp.id)}
          >
            <input
              type="checkbox"
              checked={selected.has(emp.id)}
              onChange={(e) => { e.stopPropagation(); toggleSelect(emp.id); }}
              onClick={(e) => e.stopPropagation()}
              className="rounded border-white/20 bg-white/[0.04]"
            />
            <span className="text-sm font-medium text-text-primary truncate">{emp.name}</span>
            <span className="text-sm text-text-secondary truncate">{emp.email}</span>
            <span className="text-sm text-text-secondary">{emp.connectedModels.length}</span>
            <span className="text-sm text-text-secondary">{emp.totalElements}</span>
            <span className="text-xs text-text-muted">{emp.lastSync}</span>
            <span className={cn("text-sm font-bold", riskColor(emp.riskScore))}>{emp.riskScore}%</span>
          </motion.div>

          <AnimatePresence>
            {expandedId === emp.id && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="ml-10 mt-1 glass rounded-xl p-4 space-y-2"
              >
                <p className="text-xs text-text-muted uppercase tracking-wider mb-2">LMEF Summary</p>
                {["Factual", "Reasoning", "Communication", "Knowledge", "Emotional"].map((dim, i) => {
                  const widths = [75, 60, 85, 45, 70];
                  return (
                    <div key={dim} className="flex items-center gap-3">
                      <span className="text-xs text-text-secondary w-28">{dim}</span>
                      <div className="flex-1 h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-accent-blue/60"
                          initial={{ width: 0 }}
                          animate={{ width: `${widths[i]}%` }}
                          transition={{ duration: 0.6, delay: i * 0.1 }}
                        />
                      </div>
                      <span className="text-xs text-text-muted w-8">{widths[i]}%</span>
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}
