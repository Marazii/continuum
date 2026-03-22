"use client";

import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  Pencil,
  Trash2,
  ShieldOff,
  Share2,
  Download,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { staggerContainer, staggerItem } from "@/lib/utils/animations";

type EventType = "migration" | "edit" | "delete" | "redact" | "share" | "export";

interface TimelineEvent {
  id: string;
  type: EventType;
  action: string;
  model?: string;
  element?: string;
  timestamp: string;
}

const EVENT_CONFIG: Record<EventType, { icon: typeof ArrowLeftRight; color: string }> = {
  migration: { icon: ArrowLeftRight, color: "text-accent-blue" },
  edit: { icon: Pencil, color: "text-dim-knowledge" },
  delete: { icon: Trash2, color: "text-error" },
  redact: { icon: ShieldOff, color: "text-warning" },
  share: { icon: Share2, color: "text-accent-violet" },
  export: { icon: Download, color: "text-success" },
};

interface Props {
  events?: TimelineEvent[];
}

export function ConsentTimeline({ events = [] }: Props) {
  if (events.length === 0) {
    return (
      <div className="glass rounded-xl p-8 text-center">
        <Clock className="w-8 h-8 text-text-muted mx-auto mb-3" />
        <p className="text-sm text-text-muted">No privacy events yet</p>
        <p className="text-xs text-text-muted mt-1">
          Activity will appear here as you interact with your AI models.
        </p>
      </div>
    );
  }

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="relative"
    >
      <div className="absolute left-[19px] top-0 bottom-0 w-px bg-white/[0.06]" />

      <div className="space-y-1">
        {events.map((event) => {
          const config = EVENT_CONFIG[event.type];
          const Icon = config.icon;

          return (
            <motion.div
              key={event.id}
              variants={staggerItem}
              className="relative flex items-start gap-4 pl-0 py-3 hover:bg-white/[0.02] rounded-lg px-2 transition-colors"
            >
              <span
                className={cn(
                  "relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0",
                  "bg-navy-800 border border-white/[0.08]",
                )}
              >
                <Icon className={cn("w-4 h-4", config.color)} />
              </span>

              <div className="flex-1 min-w-0 pt-1">
                <p className="text-sm text-text-primary">{event.action}</p>
                <p className="text-xs text-text-muted mt-0.5">{event.timestamp}</p>
              </div>

              {event.model && (
                <span className="shrink-0 text-[10px] font-medium text-text-muted bg-white/[0.04] rounded-full px-2 py-0.5 mt-1.5">
                  {event.model}
                </span>
              )}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
