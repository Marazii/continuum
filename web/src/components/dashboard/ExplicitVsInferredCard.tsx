"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Tooltip } from "@/components/ui/Tooltip";

interface Fact {
  dimension: string;
  key: string;
  value: unknown;
  explanation: string;
  confidence: number;
  evidence: string[];
  mention_count: number;
}

interface ExplicitVsInferredCardProps {
  explicitFacts?: Fact[];
  inferredTraits?: Fact[];
}

const VISIBLE_LIMIT = 8;

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(Math.round(value * 100) / 100);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join(', ');
  if (typeof value === 'object') {
    // Extract readable fields from common object shapes
    const obj = value as Record<string, unknown>;
    if (obj.description) return String(obj.description);
    if (obj.driver) return String(obj.driver);
    if (obj.indicator) return String(obj.indicator);
    if (obj.type) return String(obj.type);
    if (obj.breadth) return `${obj.breadth} range, ${obj.volatility} volatility`;
    // Fallback: join values
    return Object.values(obj).filter(v => typeof v === 'string').join(', ') || JSON.stringify(obj);
  }
  return String(value);
}

export function ExplicitVsInferredCard({
  explicitFacts,
  inferredTraits,
}: ExplicitVsInferredCardProps) {
  const [showAllExplicit, setShowAllExplicit] = useState(false);
  const [showAllInferred, setShowAllInferred] = useState(false);

  const hasData =
    (explicitFacts && explicitFacts.length > 0) ||
    (inferredTraits && inferredTraits.length > 0);

  return (
    <Card padding="lg">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <h3 className="text-base font-semibold text-text-primary mb-5">
          What You Shared vs What AI Inferred
        </h3>

        {!hasData ? (
          <p className="text-sm text-text-muted italic text-center py-8">
            Upload conversations to see explicit vs inferred insights
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Explicit column */}
            <Column
              title="You told AI"
              accentClass="accent-blue"
              items={explicitFacts}
              showAll={showAllExplicit}
              onToggle={() => setShowAllExplicit((v) => !v)}
            />

            {/* Inferred column */}
            <Column
              title="AI figured out"
              accentClass="accent-violet"
              items={inferredTraits}
              showAll={showAllInferred}
              onToggle={() => setShowAllInferred((v) => !v)}
            />
          </div>
        )}
      </motion.div>
    </Card>
  );
}

function Column({
  title,
  accentClass,
  items,
  showAll,
  onToggle,
}: {
  title: string;
  accentClass: string;
  items?: Fact[];
  showAll: boolean;
  onToggle: () => void;
}) {
  if (!items || items.length === 0) {
    return (
      <div>
        <h4 className={`text-sm font-medium text-${accentClass} mb-3`}>{title}</h4>
        <p className="text-xs text-text-muted italic">No data yet</p>
      </div>
    );
  }

  const visible = showAll ? items : items.slice(0, VISIBLE_LIMIT);

  return (
    <div>
      <h4 className={`text-sm font-medium text-${accentClass} mb-3`}>{title}</h4>
      <div className="space-y-2">
        {visible.map((item, i) => (
          <Tooltip
            key={`${item.key}-${i}`}
            content={
              <span className="max-w-[260px] whitespace-normal block">
                {item.explanation || "No explanation available"}
              </span>
            }
            position="top"
          >
            <motion.div
              initial={{ opacity: 0, x: accentClass === "accent-blue" ? -8 : 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04, duration: 0.3 }}
              className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 cursor-default"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-text-muted truncate">{item.key}</span>
                <span className="text-xs text-text-primary font-medium truncate max-w-[140px]">
                  {formatValue(item.value)}
                </span>
              </div>
              {/* Confidence bar */}
              <div className="mt-1.5 h-1 rounded-full bg-white/[0.06] overflow-hidden">
                <motion.div
                  className={`h-full rounded-full bg-${accentClass}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.round((item.confidence ?? 0) * 100)}%` }}
                  transition={{ delay: 0.3 + i * 0.04, duration: 0.5 }}
                />
              </div>
            </motion.div>
          </Tooltip>
        ))}
      </div>

      {items.length > VISIBLE_LIMIT && (
        <button
          onClick={onToggle}
          className={`mt-3 text-xs text-${accentClass} hover:underline`}
        >
          {showAll ? "Show less" : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}
