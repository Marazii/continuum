"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { staggerContainer, staggerItem } from "@/lib/utils/animations";
import { SensitivityBadge } from "@/components/context/SensitivityBadge";

type DiffType = "addition" | "modification" | "omission";
type Sensitivity = "health" | "political" | "financial" | "relationships" | "religious" | "none";

interface DiffElement {
  id: string;
  key: string;
  sourceValue: string;
  targetValue?: string;
  type: DiffType;
  dimension: string;
  sensitivity: Sensitivity;
  confidence: number;
}

const DIFF_CONFIG: Record<DiffType, { color: string; bg: string; label: string }> = {
  addition: { color: "text-success", bg: "bg-success/5 border-success/15", label: "New" },
  modification: { color: "text-warning", bg: "bg-warning/5 border-warning/15", label: "Modified" },
  omission: { color: "text-error", bg: "bg-error/5 border-error/15", label: "Omitted" },
};

interface Props {
  diff?: DiffElement[];
}

export function DiffViewer({ diff = [] }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const additions = diff.filter((d) => d.type === "addition");
  const modifications = diff.filter((d) => d.type === "modification");
  const omissions = diff.filter((d) => d.type === "omission");

  function renderGroup(title: string, items: DiffElement[], type: DiffType) {
    const config = DIFF_CONFIG[type];
    if (items.length === 0) return null;

    return (
      <div>
        <h3 className={cn("text-xs font-semibold uppercase tracking-wider mb-3", config.color)}>
          {title} ({items.length})
        </h3>
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-2">
          {items.map((item) => {
            const isExpanded = expandedId === item.id;

            return (
              <motion.div
                key={item.id}
                variants={staggerItem}
                className={cn("rounded-xl border p-4 transition-colors", config.bg)}
              >
                <div
                  className="flex items-center gap-3 cursor-pointer"
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-text-primary">{item.key}</span>
                      <SensitivityBadge sensitivity={item.sensitivity} />
                      {item.sensitivity !== "none" && (
                        <AlertTriangle className="w-3.5 h-3.5 text-warning" />
                      )}
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">{item.dimension}</p>
                  </div>
                  <span className={cn("text-[10px] font-medium px-2 py-0.5 rounded-full", config.color, `${config.bg.split(" ")[0]}`)}>
                    {config.label}
                  </span>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-text-muted" /> : <ChevronDown className="w-4 h-4 text-text-muted" />}
                </div>

                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    transition={{ duration: 0.2 }}
                    className="mt-3 pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-4"
                  >
                    <div>
                      <p className="text-[10px] font-medium text-text-muted mb-1">Source</p>
                      <p className="text-sm text-text-secondary">{item.sourceValue}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-text-muted mb-1">Target</p>
                      <p className="text-sm text-text-secondary">
                        {item.targetValue ?? <span className="italic text-text-muted">Not transferred</span>}
                      </p>
                    </div>
                    <div className="col-span-2 text-xs text-text-muted">
                      Confidence: {Math.round(item.confidence * 100)}%
                    </div>
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    );
  }

  if (diff.length === 0) {
    return (
      <div className="glass rounded-xl p-8 text-center">
        <p className="text-sm text-text-muted">No migration diff available</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {renderGroup("Additions", additions, "addition")}
      {renderGroup("Modifications", modifications, "modification")}
      {renderGroup("Omissions", omissions, "omission")}
    </div>
  );
}
