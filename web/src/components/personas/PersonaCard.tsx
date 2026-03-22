"use client";

import { motion } from "framer-motion";
import { Check, Brain, Cpu, MessageSquare, BookOpen, Heart } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface Persona {
  id: string;
  name: string;
  description: string;
  emoji: string;
  accentColor: string;
  isActive: boolean;
  dimensions: { factual: number; reasoning: number; communication: number; knowledge: number; emotional: number };
  connectedModels: string[];
}

interface Props {
  persona: Persona;
  onClick: () => void;
}

const DIM_ICONS = [Brain, Cpu, MessageSquare, BookOpen, Heart];
const DIM_COLORS = ["#3B82F6", "#8B5CF6", "#06B6D4", "#F59E0B", "#F43F5E"];

export function PersonaCard({ persona, onClick }: Props) {
  const dimValues = Object.values(persona.dimensions);

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      onClick={onClick}
      className={cn(
        "glass rounded-xl p-5 cursor-pointer transition-all duration-300 relative",
        persona.isActive && "border-white/[0.15]",
      )}
      style={
        persona.isActive
          ? { boxShadow: `0 0 24px ${persona.accentColor}20, 0 0 48px ${persona.accentColor}10` }
          : undefined
      }
    >
      {/* Active indicator */}
      {persona.isActive && (
        <span className="absolute top-3 right-3 flex items-center gap-1.5 text-[10px] font-medium text-success">
          <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse-sync" />
          Active
        </span>
      )}

      {/* Avatar + Name */}
      <div className="flex items-center gap-3 mb-4">
        <span
          className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
          style={{
            background: `${persona.accentColor}15`,
            border: `1px solid ${persona.accentColor}30`,
          }}
        >
          {persona.emoji}
        </span>
        <div>
          <h3 className="text-sm font-semibold text-text-primary">{persona.name}</h3>
          <p className="text-xs text-text-muted line-clamp-1">{persona.description}</p>
        </div>
      </div>

      {/* Mini dimension bars */}
      <div className="space-y-1.5 mb-4">
        {dimValues.map((value, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="w-full h-1 rounded-full bg-white/[0.06] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${value}%` }}
                transition={{ duration: 0.6, delay: i * 0.1 }}
                className="h-full rounded-full"
                style={{ backgroundColor: DIM_COLORS[i] }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Connected models */}
      <div className="flex items-center gap-1.5">
        {persona.connectedModels.map((model) => (
          <span
            key={model}
            className="text-[10px] text-text-muted bg-white/[0.04] rounded-full px-2 py-0.5"
          >
            {model}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

export type { Persona };
