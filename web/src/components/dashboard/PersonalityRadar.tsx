"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card } from "@/components/ui/Card";

interface TraitData {
  value: number; // 0-1
  explanation: string;
}

interface PersonalityRadarProps {
  traits?: {
    openness?: TraitData;
    conscientiousness?: TraitData;
    extraversion?: TraitData;
    agreeableness?: TraitData;
    neuroticism?: TraitData;
  };
}

const TRAIT_LABELS: { key: keyof NonNullable<PersonalityRadarProps["traits"]>; label: string }[] = [
  { key: "openness", label: "Openness" },
  { key: "conscientiousness", label: "Conscientiousness" },
  { key: "extraversion", label: "Extraversion" },
  { key: "agreeableness", label: "Agreeableness" },
  { key: "neuroticism", label: "Neuroticism" },
];

const CENTER = 140;
const RADIUS = 100;
const LEVELS = 4;

function polarToXY(angleDeg: number, r: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [CENTER + r * Math.cos(rad), CENTER + r * Math.sin(rad)];
}

function buildPolygonPoints(values: number[]): string {
  return values
    .map((v, i) => {
      const angle = (360 / values.length) * i;
      const [x, y] = polarToXY(angle, v * RADIUS);
      return `${x},${y}`;
    })
    .join(" ");
}

export function PersonalityRadar({ traits }: PersonalityRadarProps) {
  const [expanded, setExpanded] = useState<string | null>(null);

  const hasData = traits && TRAIT_LABELS.some((t) => traits[t.key]?.value !== undefined);

  return (
    <Card padding="lg">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <h3 className="text-base font-semibold text-text-primary mb-4">Personality Traits</h3>

        {!hasData ? (
          <div className="py-12 text-center">
            <p className="text-sm text-text-muted italic">
              Enrich your profile to unlock personality insights
            </p>
          </div>
        ) : (
          <>
            {/* SVG Radar */}
            <div className="flex justify-center">
              <svg viewBox="0 0 280 280" className="w-full max-w-[320px]">
                <defs>
                  <linearGradient id="radarFill" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.35" />
                  </linearGradient>
                  <linearGradient id="radarStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#8B5CF6" />
                  </linearGradient>
                </defs>

                {/* Grid levels */}
                {Array.from({ length: LEVELS }, (_, li) => {
                  const r = ((li + 1) / LEVELS) * RADIUS;
                  const pts = TRAIT_LABELS.map((_, i) => {
                    const angle = (360 / TRAIT_LABELS.length) * i;
                    const [x, y] = polarToXY(angle, r);
                    return `${x},${y}`;
                  }).join(" ");
                  return (
                    <polygon
                      key={li}
                      points={pts}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Axis lines */}
                {TRAIT_LABELS.map((_, i) => {
                  const angle = (360 / TRAIT_LABELS.length) * i;
                  const [x, y] = polarToXY(angle, RADIUS);
                  return (
                    <line
                      key={i}
                      x1={CENTER}
                      y1={CENTER}
                      x2={x}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Axis labels */}
                {TRAIT_LABELS.map((t, i) => {
                  const angle = (360 / TRAIT_LABELS.length) * i;
                  const [x, y] = polarToXY(angle, RADIUS + 20);
                  return (
                    <text
                      key={t.key}
                      x={x}
                      y={y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-text-secondary text-[10px]"
                    >
                      {t.label}
                    </text>
                  );
                })}

                {/* Data polygon */}
                {(() => {
                  const values = TRAIT_LABELS.map((t) => traits![t.key]?.value ?? 0);
                  const points = buildPolygonPoints(values);
                  return (
                    <motion.polygon
                      points={points}
                      fill="url(#radarFill)"
                      stroke="url(#radarStroke)"
                      strokeWidth="2"
                      initial={{ opacity: 0, scale: 0.3 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
                      style={{ transformOrigin: `${CENTER}px ${CENTER}px` }}
                    />
                  );
                })()}

                {/* Data points */}
                {TRAIT_LABELS.map((t, i) => {
                  const val = traits![t.key]?.value ?? 0;
                  const angle = (360 / TRAIT_LABELS.length) * i;
                  const [x, y] = polarToXY(angle, val * RADIUS);
                  return (
                    <motion.circle
                      key={t.key}
                      cx={x}
                      cy={y}
                      r="4"
                      fill="#8B5CF6"
                      stroke="#0B0F1A"
                      strokeWidth="2"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.6 + i * 0.1 }}
                    />
                  );
                })}
              </svg>
            </div>

            {/* Clickable trait labels */}
            <div className="mt-4 space-y-1">
              {TRAIT_LABELS.map((t) => {
                const trait = traits![t.key];
                if (!trait) return null;
                const isOpen = expanded === t.key;
                return (
                  <div key={t.key}>
                    <button
                      onClick={() => setExpanded(isOpen ? null : t.key)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.04] transition-colors text-left"
                    >
                      <span className="text-sm text-text-primary">{t.label}</span>
                      <span className="text-xs text-text-muted">
                        {Math.round(trait.value * 100)}%
                      </span>
                    </button>
                    <AnimatePresence>
                      {isOpen && trait.explanation && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <p className="px-3 pb-2 text-xs text-text-secondary leading-relaxed">
                            {trait.explanation}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </motion.div>
    </Card>
  );
}
