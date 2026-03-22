"use client";

import { motion } from "framer-motion";
import { Camera, RefreshCw, Zap, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Phase = "snapshot" | "transform" | "inject" | "verify";

interface Step {
  key: Phase;
  label: string;
  description: string;
  icon: typeof Camera;
}

const STEPS: Step[] = [
  { key: "snapshot", label: "Snapshot", description: "Capturing your context...", icon: Camera },
  { key: "transform", label: "Transform", description: "Formatting for target model...", icon: RefreshCw },
  { key: "inject", label: "Inject", description: "Sending context to target...", icon: Zap },
  { key: "verify", label: "Verify", description: "Confirming continuity...", icon: CheckCircle2 },
];

interface Props {
  currentPhase: Phase;
  completedPhases: Phase[];
}

export function MigrationStepper({ currentPhase, completedPhases }: Props) {
  const currentIdx = STEPS.findIndex((s) => s.key === currentPhase);

  return (
    <div className="space-y-3">
      {STEPS.map((step, i) => {
        const Icon = step.icon;
        const isCompleted = completedPhases.includes(step.key);
        const isCurrent = step.key === currentPhase;
        const isPending = !isCompleted && !isCurrent;

        return (
          <motion.div
            key={step.key}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className={cn(
              "flex items-center gap-4 rounded-xl px-5 py-4 transition-all duration-300",
              isCurrent && "glass border border-accent-blue/20",
              isCompleted && "bg-success/5",
              isPending && "opacity-40",
            )}
          >
            <span
              className={cn(
                "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                isCurrent && "bg-accent-blue/10 text-accent-blue",
                isCompleted && "bg-success/10 text-success",
                isPending && "bg-white/[0.04] text-text-muted",
              )}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Icon className={cn("w-5 h-5", isCurrent && "animate-pulse-sync")} />
              )}
            </span>
            <div>
              <p
                className={cn(
                  "text-sm font-medium",
                  isCurrent && "text-text-primary",
                  isCompleted && "text-success",
                  isPending && "text-text-muted",
                )}
              >
                {step.label}
              </p>
              <p className="text-xs text-text-muted">{step.description}</p>
            </div>
            {isCurrent && (
              <motion.div
                className="ml-auto w-5 h-5 border-2 border-accent-blue/40 border-t-accent-blue rounded-full"
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

export type { Phase };
