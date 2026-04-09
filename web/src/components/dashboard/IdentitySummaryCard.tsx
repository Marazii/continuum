"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";

interface IdentitySummaryCardProps {
  summary?: string;
  name?: string;
  totalElements: number;
  modelsConnected: number;
}

function topDimensionLabel(total: number): string {
  if (total === 0) return "—";
  // Placeholder — in a real implementation this would accept counts per dimension
  return "Factual";
}

export function IdentitySummaryCard({
  summary,
  name,
  totalElements,
  modelsConnected,
}: IdentitySummaryCardProps) {
  return (
    <Card padding="lg" className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        {/* Top section — avatar + identity */}
        <div className="flex items-start gap-6">
          {/* Gradient avatar placeholder */}
          <div className="shrink-0 w-20 h-20 rounded-full bg-gradient-to-br from-accent-blue via-accent-violet to-accent-cyan flex items-center justify-center">
            <span className="text-3xl font-bold text-white/90">
              {name ? name.charAt(0).toUpperCase() : "?"}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-text-primary truncate">
              {name || "Your Identity"}
            </h2>

            {summary ? (
              <p className="mt-1.5 text-sm text-text-secondary leading-relaxed line-clamp-3">
                {(() => {
                  try {
                    const parsed = typeof summary === 'string' && summary.trim().startsWith('{') ? JSON.parse(summary) : null;
                    return parsed?.sentence ?? parsed?.summary ?? summary;
                  } catch { return summary; }
                })()}
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-text-muted italic">
                Upload conversations to generate your identity summary
              </p>
            )}
          </div>
        </div>

        {/* Quick stats row */}
        <div className="mt-6 grid grid-cols-3 gap-4">
          <StatCell label="Elements" value={totalElements} />
          <StatCell label="Models" value={modelsConnected} />
          <StatCell label="Top Dimension" value={topDimensionLabel(totalElements)} />
        </div>
      </motion.div>
    </Card>
  );
}

function StatCell({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-4 py-3 text-center">
      <p className="text-lg font-semibold text-text-primary">{value}</p>
      <p className="text-[11px] text-text-muted uppercase tracking-wider mt-0.5">{label}</p>
    </div>
  );
}
