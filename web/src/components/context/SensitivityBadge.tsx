"use client";

import { cn } from "@/lib/utils/cn";

type Sensitivity = "health" | "political" | "financial" | "relationships" | "religious" | "none";

const CONFIG: Record<Sensitivity, { bg: string; text: string; label: string }> = {
  health: { bg: "bg-sens-health/10", text: "text-sens-health", label: "Health" },
  political: { bg: "bg-sens-political/10", text: "text-sens-political", label: "Political" },
  financial: { bg: "bg-sens-financial/10", text: "text-sens-financial", label: "Financial" },
  relationships: { bg: "bg-sens-relationships/10", text: "text-sens-relationships", label: "Relationships" },
  religious: { bg: "bg-sens-religious/10", text: "text-sens-religious", label: "Religious" },
  none: { bg: "bg-white/[0.04]", text: "text-text-muted", label: "None" },
};

interface Props {
  sensitivity: Sensitivity;
  className?: string;
}

export function SensitivityBadge({ sensitivity, className }: Props) {
  if (sensitivity === "none") return null;
  const config = CONFIG[sensitivity];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium",
        config.bg,
        config.text,
        className,
      )}
    >
      {config.label}
    </span>
  );
}
