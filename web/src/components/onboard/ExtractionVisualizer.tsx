"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { MODEL_META, type AIModel } from "@/lib/types/models";

const DIMENSION_COLORS = [
  { name: "Factual", color: "#3B82F6" },
  { name: "Reasoning", color: "#8B5CF6" },
  { name: "Communication", color: "#06B6D4" },
  { name: "Knowledge", color: "#F59E0B" },
  { name: "Emotional", color: "#F43F5E" },
];

const SNIPPETS = [
  "Occupation: Developer",
  "Prefers concise answers",
  "Casual communication style",
  "Expert in TypeScript",
  "Analytical reasoning",
  "Data-driven decisions",
  "Enjoys metaphors",
  "Works at a startup",
  "Located in San Francisco",
  "Prefers step-by-step explanations",
  "High empathy preference",
  "Direct conflict approach",
  "Interested in AI and ML",
  "Moderate humor appreciation",
  "Uses code examples frequently",
];

interface Props {
  connectedModels: AIModel[];
}

export function ExtractionVisualizer({ connectedModels }: Props) {
  const router = useRouter();
  const [progress, setProgress] = useState(0);
  const [activeSnippets, setActiveSnippets] = useState<
    { id: number; text: string; angle: number; dim: number }[]
  >([]);
  const [complete, setComplete] = useState(false);
  const [snippetId, setSnippetId] = useState(0);

  // Simulate extraction progress
  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          clearInterval(interval);
          return 100;
        }
        return p + 1.5;
      });
    }, 200);
    return () => clearInterval(interval);
  }, []);

  // Spawn floating snippets
  useEffect(() => {
    if (progress >= 100) return;
    const interval = setInterval(() => {
      setSnippetId((id) => id + 1);
      setActiveSnippets((prev) => {
        const text = SNIPPETS[Math.floor(Math.random() * SNIPPETS.length)];
        const angle = Math.random() * 360;
        const dim = Math.floor(Math.random() * 5);
        const next = [...prev, { id: snippetId, text, angle, dim }];
        return next.slice(-6); // keep max 6 visible
      });
    }, 1200);
    return () => clearInterval(interval);
  }, [progress, snippetId]);

  // Trigger completion
  useEffect(() => {
    if (progress >= 100 && !complete) {
      const timer = setTimeout(() => setComplete(true), 800);
      return () => clearTimeout(timer);
    }
  }, [progress, complete]);

  const modelPositions = useMemo(() => {
    return connectedModels.map((m, i) => ({
      model: m,
      angle: (360 / Math.max(connectedModels.length, 1)) * i - 90,
    }));
  }, [connectedModels]);

  const orbSize = 260;
  const cx = orbSize / 2;
  const cy = orbSize / 2;

  return (
    <div className="flex flex-col items-center">
      {!complete ? (
        <>
          <motion.h2
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-xl font-semibold text-text-primary mb-1"
          >
            Building your identity...
          </motion.h2>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-sm text-text-secondary mb-10"
          >
            Analyzing your conversations across {connectedModels.length} model
            {connectedModels.length > 1 ? "s" : ""}
          </motion.p>
        </>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center mb-8"
        >
          <h2 className="text-3xl font-bold gradient-text mb-2">
            Your digital self is ready
          </h2>
          <p className="text-sm text-text-secondary">
            Your models are now connected. Context syncs automatically.
          </p>
        </motion.div>
      )}

      {/* Orb container */}
      <div className="relative" style={{ width: orbSize, height: orbSize }}>
        <svg
          viewBox={`0 0 ${orbSize} ${orbSize}`}
          className="w-full h-full"
        >
          {/* LMEF dimension rings */}
          {DIMENSION_COLORS.map((dim, i) => {
            const radius = 45 + i * 18;
            const ringProgress = Math.min(progress / 100, 1);
            const circumference = 2 * Math.PI * radius;
            const fillFraction = Math.min(
              1,
              Math.max(0, (ringProgress - i * 0.12) / 0.5),
            );
            const offset = circumference * (1 - fillFraction);

            return (
              <g key={dim.name}>
                {/* Track */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={dim.color}
                  strokeOpacity={0.08}
                  strokeWidth={3}
                />
                {/* Fill */}
                <motion.circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={dim.color}
                  strokeWidth={complete ? 5 : 3}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  strokeOpacity={0.5 + fillFraction * 0.5}
                  style={{
                    transform: `rotate(-90deg)`,
                    transformOrigin: `${cx}px ${cy}px`,
                    filter: fillFraction > 0.8 ? `drop-shadow(0 0 4px ${dim.color})` : "none",
                  }}
                  transition={{ duration: 0.3 }}
                />
              </g>
            );
          })}

          {/* Center glow */}
          <circle
            cx={cx}
            cy={cy}
            r={20}
            fill="url(#centerGlow)"
            opacity={complete ? 0.9 : 0.5}
          />
          <defs>
            <radialGradient id="centerGlow">
              <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.8" />
              <stop offset="60%" stopColor="#3B82F6" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
            </radialGradient>
          </defs>
        </svg>

        {/* Orbiting model logos */}
        {modelPositions.map(({ model, angle }) => {
          const meta = MODEL_META[model];
          const orbitRadius = 145;
          const rad = ((angle + progress * 0.3) * Math.PI) / 180;
          const x = cx + orbitRadius * Math.cos(rad);
          const y = cy + orbitRadius * Math.sin(rad);

          return (
            <motion.span
              key={model}
              className="absolute w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-lg"
              style={{
                backgroundColor: meta.color,
                left: x - 16,
                top: y - 16,
              }}
              animate={{
                left: x - 16,
                top: y - 16,
              }}
              transition={{ duration: 0.2, ease: "linear" }}
            >
              {meta.name[0]}
            </motion.span>
          );
        })}

        {/* Floating snippets */}
        <AnimatePresence>
          {activeSnippets.map((snippet) => {
            const rad = (snippet.angle * Math.PI) / 180;
            const startX = cx + 180 * Math.cos(rad);
            const startY = cy + 180 * Math.sin(rad);
            const dim = DIMENSION_COLORS[snippet.dim];

            return (
              <motion.span
                key={snippet.id}
                initial={{ opacity: 0, x: startX - cx, y: startY - cy, scale: 0.7 }}
                animate={{ opacity: [0, 1, 1, 0], x: 0, y: 0, scale: [0.7, 1, 0.8, 0.3] }}
                transition={{ duration: 2.5, ease: "easeIn" }}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap pointer-events-none"
                style={{ color: dim.color }}
              >
                <span className="text-xs font-medium px-2 py-1 rounded-full bg-navy-900/80 border border-white/5">
                  {snippet.text}
                </span>
              </motion.span>
            );
          })}
        </AnimatePresence>

        {/* Dimension labels (appear as rings fill) */}
        {DIMENSION_COLORS.map((dim, i) => {
          const show = progress > (i + 1) * 18;
          const angle = -110 + i * 25;
          const rad = (angle * Math.PI) / 180;
          const labelRadius = 45 + i * 18 + 12;
          const x = cx + labelRadius * Math.cos(rad);
          const y = cy + labelRadius * Math.sin(rad);

          return (
            <AnimatePresence key={dim.name}>
              {show && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute text-[10px] font-medium pointer-events-none"
                  style={{
                    left: x,
                    top: y,
                    color: dim.color,
                  }}
                >
                  {dim.name}
                </motion.span>
              )}
            </AnimatePresence>
          );
        })}
      </div>

      {/* Progress bar */}
      {!complete && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="w-full max-w-xs mt-10"
        >
          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-accent-blue to-accent-violet"
              style={{ width: `${Math.min(progress, 100)}%` }}
              transition={{ duration: 0.2 }}
            />
          </div>
          <p className="text-xs text-text-muted text-center mt-3">
            {Math.min(Math.round(progress), 100)}% &mdash; Analyzing your conversations...
          </p>
        </motion.div>
      )}

      {/* CTA */}
      {complete && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mt-10"
        >
          <Button size="lg" onClick={() => router.push("/dashboard")}>
            Enter Continuum
          </Button>
        </motion.div>
      )}
    </div>
  );
}
