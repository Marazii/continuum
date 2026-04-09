"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { Brain, Cpu, MessageSquare, BookOpen, Heart } from "lucide-react";

const DIMENSIONS = [
  { key: "factual", label: "Factual", icon: Brain, color: "#3B82F6", description: "Who you are — name, location, occupation, relationships" },
  { key: "reasoning", label: "Reasoning", icon: Cpu, color: "#8B5CF6", description: "How you think — logic patterns, biases, personality traits" },
  { key: "communication", label: "Communication", icon: MessageSquare, color: "#06B6D4", description: "How you express — tone, verbosity, preferred formats" },
  { key: "knowledge", label: "Knowledge", icon: BookOpen, color: "#F59E0B", description: "What you know — domains, interests, skills, topics" },
  { key: "emotional", label: "Emotional", icon: Heart, color: "#F43F5E", description: "How you feel — sentiment, motivations, stress patterns" },
] as const;

interface DimensionCirclesProps {
  counts: Record<string, number>;
}

export function DimensionCircles({ counts }: DimensionCirclesProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="glass rounded-2xl border border-glass-border p-6">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-6">
        Identity Dimensions
      </h3>

      <div className="flex items-center justify-center gap-6 flex-wrap">
        {DIMENSIONS.map((dim, i) => {
          const count = counts[dim.key] ?? 0;
          const isHovered = hovered === dim.key;
          const Icon = dim.icon;
          const size = Math.max(80, Math.min(130, 80 + count * 4));

          return (
            <motion.div
              key={dim.key}
              className="flex flex-col items-center gap-2 cursor-pointer"
              onMouseEnter={() => setHovered(dim.key)}
              onMouseLeave={() => setHovered(null)}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.4 }}
            >
              {/* Circle */}
              <motion.div
                className="relative rounded-full flex items-center justify-center"
                style={{
                  width: size,
                  height: size,
                  background: `radial-gradient(circle at 35% 35%, ${dim.color}40, ${dim.color}15 60%, transparent)`,
                  border: `2px solid ${dim.color}${isHovered ? '80' : '30'}`,
                  boxShadow: isHovered
                    ? `0 0 30px ${dim.color}30, inset 0 0 20px ${dim.color}10`
                    : `0 0 10px ${dim.color}10`,
                }}
                animate={{
                  scale: isHovered ? 1.12 : 1,
                  y: isHovered ? -8 : 0,
                }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
              >
                {/* Inner glow */}
                <motion.div
                  className="absolute inset-2 rounded-full"
                  style={{
                    background: `radial-gradient(circle at 40% 40%, ${dim.color}25, transparent 70%)`,
                  }}
                  animate={{
                    opacity: isHovered ? 1 : 0.5,
                  }}
                />

                {/* Icon + Count */}
                <div className="relative z-10 flex flex-col items-center gap-1">
                  <Icon
                    className="w-5 h-5"
                    style={{ color: dim.color }}
                  />
                  <span
                    className="text-lg font-bold"
                    style={{ color: dim.color }}
                  >
                    {count}
                  </span>
                </div>

                {/* Particle dots */}
                {isHovered && (
                  <>
                    {[...Array(6)].map((_, j) => (
                      <motion.div
                        key={j}
                        className="absolute w-1 h-1 rounded-full"
                        style={{ backgroundColor: dim.color }}
                        initial={{
                          x: 0, y: 0, opacity: 0.8,
                        }}
                        animate={{
                          x: Math.cos((j / 6) * Math.PI * 2) * (size * 0.55),
                          y: Math.sin((j / 6) * Math.PI * 2) * (size * 0.55),
                          opacity: [0.8, 0.3, 0.8],
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          delay: j * 0.15,
                        }}
                      />
                    ))}
                  </>
                )}
              </motion.div>

              {/* Label */}
              <span className="text-xs font-medium text-text-muted">{dim.label}</span>

              {/* Tooltip */}
              <motion.div
                className="absolute mt-2 px-3 py-2 rounded-lg text-xs max-w-[200px] text-center pointer-events-none"
                style={{
                  background: `${dim.color}15`,
                  border: `1px solid ${dim.color}30`,
                  color: dim.color,
                  top: size + 40,
                }}
                initial={{ opacity: 0, y: -5 }}
                animate={{
                  opacity: isHovered ? 1 : 0,
                  y: isHovered ? 0 : -5,
                }}
                transition={{ duration: 0.2 }}
              >
                {dim.description}
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      {/* Total strip */}
      <div className="mt-6 pt-4 border-t border-white/[0.06] flex items-center justify-center gap-4">
        <span className="text-xs text-text-muted">Total Elements</span>
        <span className="text-lg font-bold text-text-primary">{total}</span>
      </div>
    </div>
  );
}
