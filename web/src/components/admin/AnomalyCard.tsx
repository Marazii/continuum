"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Eye, ArrowUpRight, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

interface Anomaly {
  id: string;
  employee: string;
  type: string;
  description: string;
  confidence: number;
  timestamp: string;
}

interface Props {
  anomaly: Anomaly;
  index: number;
  onDismiss?: () => void;
}

export function AnomalyCard({ anomaly, index, onDismiss }: Props) {
  const severity = anomaly.confidence >= 70 ? "high" : anomaly.confidence >= 40 ? "medium" : "low";
  const severityColor = {
    high: "border-error/20 bg-error/[0.03]",
    medium: "border-warning/20 bg-warning/[0.03]",
    low: "border-success/20 bg-success/[0.03]",
  }[severity];

  const barColor = {
    high: "bg-error",
    medium: "bg-warning",
    low: "bg-success",
  }[severity];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      className={cn("rounded-xl border p-5 space-y-3", severityColor)}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className={cn("w-4 h-4", severity === "high" ? "text-error" : severity === "medium" ? "text-warning" : "text-success")} />
          <span className="text-sm font-semibold text-text-primary">{anomaly.type}</span>
        </div>
        <span className="text-xs text-text-muted">{anomaly.timestamp}</span>
      </div>

      <p className="text-sm text-text-secondary">{anomaly.description}</p>

      <div className="flex items-center gap-3">
        <span className="text-xs text-text-muted">Employee:</span>
        <span className="text-sm text-text-primary">{anomaly.employee}</span>
      </div>

      {/* Confidence bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-muted">Confidence</span>
          <span className={cn("text-xs font-bold", severity === "high" ? "text-error" : severity === "medium" ? "text-warning" : "text-success")}>
            {anomaly.confidence}%
          </span>
        </div>
        <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
          <motion.div
            className={cn("h-full rounded-full", barColor)}
            initial={{ width: 0 }}
            animate={{ width: `${anomaly.confidence}%` }}
            transition={{ duration: 0.8, delay: index * 0.08 + 0.2 }}
          />
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <Button size="sm" variant="ghost" leftIcon={<X className="w-3.5 h-3.5" />} onClick={onDismiss}>
          Dismiss
        </Button>
        <Button size="sm" variant="ghost" leftIcon={<Eye className="w-3.5 h-3.5" />}>
          Investigate
        </Button>
        <Button size="sm" variant="ghost" leftIcon={<ArrowUpRight className="w-3.5 h-3.5" />}>
          Escalate
        </Button>
      </div>
    </motion.div>
  );
}

export type { Anomaly };
