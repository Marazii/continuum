"use client";

import { motion } from "framer-motion";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface Props {
  score: number;
  elementsTransferred: number;
  totalElements: number;
  targetModel: string;
  onTestIt: () => void;
}

export function ContinuityScoreCard({
  score,
  elementsTransferred,
  totalElements,
  targetModel,
  onTestIt,
}: Props) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - score / 100);
  const color = score >= 80 ? "#10B981" : score >= 60 ? "#F59E0B" : "#EF4444";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="glass rounded-2xl p-8 text-center max-w-sm mx-auto"
    >
      {/* Score gauge */}
      <div className="relative w-28 h-28 mx-auto mb-5">
        <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
          <circle cx="56" cy="56" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="7" />
          <motion.circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
            style={{ filter: `drop-shadow(0 0 8px ${color}66)` }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold text-text-primary">{score}%</span>
        </div>
      </div>

      <h3 className="text-lg font-semibold text-text-primary mb-1">
        Context Continuity Score
      </h3>
      <p className="text-sm text-text-secondary mb-1">
        {elementsTransferred} of {totalElements} elements transferred to {targetModel}
      </p>
      <p className="text-xs text-text-muted mb-6">
        Your identity has been successfully migrated
      </p>

      <Button
        size="lg"
        onClick={onTestIt}
        rightIcon={<ExternalLink className="w-4 h-4" />}
        className="w-full"
      >
        Test it out in {targetModel}
      </Button>
    </motion.div>
  );
}
