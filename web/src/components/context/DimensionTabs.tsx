"use client";

import { motion } from "framer-motion";
import { Brain, Cpu, MessageSquare, BookOpen, Heart } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { LMEFDimension } from "@/lib/types/lmef";

interface DimensionConfig {
  key: LMEFDimension;
  label: string;
  icon: typeof Brain;
  color: string;
  count: number;
}

const DIMENSIONS: DimensionConfig[] = [
  { key: "factual", label: "Factual", icon: Brain, color: "dim-factual", count: 0 },
  { key: "reasoning", label: "Reasoning", icon: Cpu, color: "dim-reasoning", count: 0 },
  { key: "communication", label: "Communication", icon: MessageSquare, color: "dim-communication", count: 0 },
  { key: "knowledge", label: "Knowledge", icon: BookOpen, color: "dim-knowledge", count: 0 },
  { key: "emotional", label: "Emotional", icon: Heart, color: "dim-emotional", count: 0 },
];

interface Props {
  active: LMEFDimension;
  onChange: (dim: LMEFDimension) => void;
  counts?: Record<LMEFDimension, number>;
}

export function DimensionTabs({ active, onChange, counts }: Props) {
  return (
    <nav className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
      {DIMENSIONS.map((dim) => {
        const Icon = dim.icon;
        const isActive = active === dim.key;
        const count = counts?.[dim.key] ?? dim.count;

        return (
          <button
            key={dim.key}
            onClick={() => onChange(dim.key)}
            className={cn(
              "relative flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all duration-200 shrink-0",
              "hover:bg-white/[0.04]",
              isActive && "bg-white/[0.06] border border-white/[0.08]",
              !isActive && "border border-transparent",
            )}
          >
            {isActive && (
              <motion.div
                layoutId="dimension-indicator"
                className={`absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 rounded-full bg-${dim.color} hidden lg:block`}
                transition={{ duration: 0.2 }}
              />
            )}
            <Icon
              className={cn(
                "w-4.5 h-4.5 shrink-0",
                isActive ? `text-${dim.color}` : "text-text-muted",
              )}
            />
            <div className="min-w-0">
              <p
                className={cn(
                  "text-sm font-medium",
                  isActive ? "text-text-primary" : "text-text-secondary",
                )}
              >
                {dim.label}
              </p>
              <p className="text-xs text-text-muted">{count} elements</p>
            </div>
          </button>
        );
      })}
    </nav>
  );
}

export { DIMENSIONS };
export type { DimensionConfig };
