"use client";

import { motion } from "framer-motion";

interface Props {
  sourceColor: string;
  targetColor: string;
  active?: boolean;
}

export function BridgeAnimation({ sourceColor, targetColor, active = false }: Props) {
  return (
    <div className="relative w-full h-16 flex items-center justify-center">
      {/* Bridge line */}
      <div className="absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

      {/* Flowing particles */}
      {active && (
        <>
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 rounded-full"
              style={{ background: `linear-gradient(135deg, ${sourceColor}, ${targetColor})` }}
              initial={{ left: "20%", opacity: 0, scale: 0.5 }}
              animate={{
                left: ["20%", "80%"],
                opacity: [0, 1, 1, 0],
                scale: [0.5, 1, 1, 0.5],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                delay: i * 0.4,
                ease: "easeInOut",
              }}
            />
          ))}
        </>
      )}

      {/* Arrow */}
      <svg viewBox="0 0 24 24" className="w-6 h-6 text-text-muted relative z-10">
        <path
          d="M5 12h14m-7-7 7 7-7 7"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    </div>
  );
}
