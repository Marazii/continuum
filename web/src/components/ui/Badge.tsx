"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/* ---------- Status ---------- */
type StatusValue = "completed" | "failed" | "pending" | "syncing";

const statusColors: Record<StatusValue, { dot: string; bg: string; text: string }> = {
  completed: { dot: "bg-success", bg: "bg-success/10", text: "text-success" },
  failed: { dot: "bg-error", bg: "bg-error/10", text: "text-error" },
  pending: { dot: "bg-warning", bg: "bg-warning/10", text: "text-warning" },
  syncing: { dot: "bg-info animate-pulse-sync", bg: "bg-info/10", text: "text-info" },
};

/* ---------- Sensitivity ---------- */
type SensitivityValue = "health" | "political" | "financial" | "relationships" | "religious";

const sensitivityColors: Record<SensitivityValue, { dot: string; bg: string; text: string }> = {
  health: { dot: "bg-sens-health", bg: "bg-sens-health/10", text: "text-sens-health" },
  political: { dot: "bg-sens-political", bg: "bg-sens-political/10", text: "text-sens-political" },
  financial: { dot: "bg-sens-financial", bg: "bg-sens-financial/10", text: "text-sens-financial" },
  relationships: { dot: "bg-sens-relationships", bg: "bg-sens-relationships/10", text: "text-sens-relationships" },
  religious: { dot: "bg-sens-religious", bg: "bg-sens-religious/10", text: "text-sens-religious" },
};

/* ---------- Tier ---------- */
type TierValue = "free" | "personal" | "pro" | "enterprise";

const tierColors: Record<TierValue, { dot: string; bg: string; text: string }> = {
  free: { dot: "bg-text-muted", bg: "bg-white/[0.04]", text: "text-text-secondary" },
  personal: { dot: "bg-accent-blue", bg: "bg-accent-blue/10", text: "text-accent-blue" },
  pro: { dot: "bg-accent-violet", bg: "bg-accent-violet/10", text: "text-accent-violet" },
  enterprise: { dot: "bg-accent-cyan", bg: "bg-accent-cyan/10", text: "text-accent-cyan" },
};

/* ---------- Dimension ---------- */
type DimensionValue = "factual" | "reasoning" | "communication" | "knowledge" | "emotional";

const dimensionColors: Record<DimensionValue, { dot: string; bg: string; text: string }> = {
  factual: { dot: "bg-dim-factual", bg: "bg-dim-factual/10", text: "text-dim-factual" },
  reasoning: { dot: "bg-dim-reasoning", bg: "bg-dim-reasoning/10", text: "text-dim-reasoning" },
  communication: { dot: "bg-dim-communication", bg: "bg-dim-communication/10", text: "text-dim-communication" },
  knowledge: { dot: "bg-dim-knowledge", bg: "bg-dim-knowledge/10", text: "text-dim-knowledge" },
  emotional: { dot: "bg-dim-emotional", bg: "bg-dim-emotional/10", text: "text-dim-emotional" },
};

/* ---------- Badge component ---------- */
type BadgeVariant =
  | { variant: "status"; value: StatusValue }
  | { variant: "sensitivity"; value: SensitivityValue }
  | { variant: "tier"; value: TierValue }
  | { variant: "dimension"; value: DimensionValue };

type BadgeProps = BadgeVariant & {
  className?: string;
  children?: ReactNode;
};

function getColors(variant: string, value: string) {
  switch (variant) {
    case "status":
      return statusColors[value as StatusValue];
    case "sensitivity":
      return sensitivityColors[value as SensitivityValue];
    case "tier":
      return tierColors[value as TierValue];
    case "dimension":
      return dimensionColors[value as DimensionValue];
    default:
      return { dot: "bg-text-muted", bg: "bg-white/[0.04]", text: "text-text-secondary" };
  }
}

function formatLabel(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function Badge({ variant, value, className, children }: BadgeProps) {
  const colors = getColors(variant, value);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        colors.bg,
        colors.text,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", colors.dot)} />
      {children ?? formatLabel(value)}
    </span>
  );
}
