"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";

interface CommunicationStyleCardProps {
  formality?: { value: string; explanation?: string };
  verbosity?: { value: string; explanation?: string };
  directness?: { value: number; explanation?: string };
  preferredFormats?: string[];
  behavioralInsights?: Array<{ value: string; explanation?: string }> | string[];
}

/* Map string descriptors to a 0-1 position for the gauge */
const FORMALITY_MAP: Record<string, number> = {
  "very informal": 0.1,
  informal: 0.25,
  "somewhat informal": 0.35,
  neutral: 0.5,
  "somewhat formal": 0.65,
  formal: 0.75,
  "very formal": 0.9,
};

const VERBOSITY_MAP: Record<string, number> = {
  "very terse": 0.1,
  terse: 0.25,
  "somewhat terse": 0.35,
  moderate: 0.5,
  "somewhat verbose": 0.65,
  verbose: 0.75,
  "very verbose": 0.9,
};

function resolvePosition(value: string | number | undefined, map: Record<string, number>): number {
  if (value === undefined || value === null) return 0.5;
  if (typeof value === "number") return Math.max(0, Math.min(1, value));
  const lower = String(value).toLowerCase().trim();
  return map[lower] ?? 0.5;
}

function GaugeBar({
  label,
  leftLabel,
  rightLabel,
  position,
  color,
  delay,
}: {
  label: string;
  leftLabel: string;
  rightLabel: string;
  position: number;
  color: string;
  delay: number;
}) {
  return (
    <div>
      <p className="text-xs text-text-muted mb-1.5">{label}</p>
      <div className="relative h-2 rounded-full bg-white/[0.06]">
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-navy-900"
          style={{ backgroundColor: color, filter: `drop-shadow(0 0 6px ${color}88)` }}
          initial={{ left: "50%" }}
          animate={{ left: `${position * 100}%` }}
          transition={{ delay, duration: 0.7, ease: "easeOut" }}
        />
      </div>
      <div className="flex justify-between mt-1">
        <span className="text-[10px] text-text-muted">{leftLabel}</span>
        <span className="text-[10px] text-text-muted">{rightLabel}</span>
      </div>
    </div>
  );
}

export function CommunicationStyleCard({
  formality,
  verbosity,
  directness,
  preferredFormats,
  behavioralInsights,
}: CommunicationStyleCardProps) {
  const hasData = formality || verbosity || directness !== undefined;

  return (
    <Card padding="lg">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <h3 className="text-base font-semibold text-text-primary mb-5">Communication Style</h3>

        {!hasData ? (
          <p className="text-sm text-text-muted italic text-center py-8">
            Enrich your profile to see communication insights
          </p>
        ) : (
          <div className="space-y-5">
            {/* Gauges */}
            <GaugeBar
              label="Formality"
              leftLabel="Very Informal"
              rightLabel="Very Formal"
              position={resolvePosition(formality?.value, FORMALITY_MAP)}
              color="#3B82F6"
              delay={0.1}
            />
            <GaugeBar
              label="Verbosity"
              leftLabel="Very Terse"
              rightLabel="Very Verbose"
              position={resolvePosition(verbosity?.value, VERBOSITY_MAP)}
              color="#8B5CF6"
              delay={0.2}
            />
            <GaugeBar
              label="Directness"
              leftLabel="Indirect"
              rightLabel="Direct"
              position={
                typeof directness === "object" && directness !== null
                  ? (directness as any).value ?? 0.5
                  : typeof directness === "number"
                    ? directness
                    : 0.5
              }
              color="#06B6D4"
              delay={0.3}
            />

            {/* Preferred formats */}
            {preferredFormats && preferredFormats.length > 0 && (
              <div>
                <p className="text-xs text-text-muted mb-2">Preferred Formats</p>
                <div className="flex flex-wrap gap-1.5">
                  {preferredFormats.map((fmt) => {
                    const label = typeof fmt === "string" ? fmt : (fmt as any).value ?? String(fmt);
                    return (
                      <span
                        key={label}
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-accent-blue/10 text-accent-blue"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Behavioral insights */}
            {behavioralInsights && behavioralInsights.length > 0 && (
              <div>
                <p className="text-xs text-text-muted mb-2">Behavioral Insights</p>
                <ul className="space-y-1">
                  {behavioralInsights.map((insight, i) => {
                    const text =
                      typeof insight === "string"
                        ? insight
                        : (insight as any).value ?? String(insight);
                    return (
                      <li key={i} className="flex items-start gap-2">
                        <span className="shrink-0 mt-1.5 w-1 h-1 rounded-full bg-text-muted" />
                        <span className="text-xs text-text-secondary italic leading-relaxed">
                          {text}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </Card>
  );
}
