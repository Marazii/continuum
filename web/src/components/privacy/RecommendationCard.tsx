"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface Props {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  severity: "low" | "medium" | "high";
}

const severityColors = {
  low: { bg: "bg-info/5", border: "border-info/15", icon: "text-info" },
  medium: { bg: "bg-warning/5", border: "border-warning/15", icon: "text-warning" },
  high: { bg: "bg-error/5", border: "border-error/15", icon: "text-error" },
};

export function RecommendationCard({ title, description, actionLabel, onAction, severity }: Props) {
  const colors = severityColors[severity];

  return (
    <div className={`rounded-xl ${colors.bg} border ${colors.border} p-4 flex items-start gap-3`}>
      <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${colors.icon}`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary">{title}</p>
        <p className="text-xs text-text-secondary mt-0.5">{description}</p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={onAction}
        rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
      >
        {actionLabel}
      </Button>
    </div>
  );
}
