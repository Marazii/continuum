"use client";

import { cn } from "@/lib/utils/cn";
import type { ConnectedModel } from "@/lib/types/models";

interface Props {
  status: ConnectedModel["status"];
  color?: string;
}

const STATUS_CONFIG: Record<
  ConnectedModel["status"],
  { dot: string; label: string; animate?: string }
> = {
  connected: { dot: "bg-success", label: "Live", animate: "animate-pulse-sync" },
  syncing: { dot: "bg-info", label: "Syncing...", animate: "animate-pulse-sync" },
  disconnected: { dot: "bg-text-muted", label: "Disconnected" },
  error: { dot: "bg-error", label: "Error", animate: "animate-pulse-sync" },
};

export function SyncIndicator({ status, color }: Props) {
  const config = STATUS_CONFIG[status];

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn("w-2 h-2 rounded-full shrink-0", config.dot, config.animate)}
        style={
          status === "connected" && color
            ? { boxShadow: `0 0 6px ${color}88` }
            : undefined
        }
      />
      <span
        className={cn(
          "text-xs font-medium",
          status === "connected" && "text-success",
          status === "syncing" && "text-info",
          status === "disconnected" && "text-text-muted",
          status === "error" && "text-error",
        )}
      >
        {config.label}
      </span>
    </span>
  );
}
