"use client";

import { cn } from "@/lib/utils/cn";

type SpinnerSize = "sm" | "md" | "lg";

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
}

const sizeMap: Record<SpinnerSize, { wh: string; stroke: number }> = {
  sm: { wh: "w-4 h-4", stroke: 2.5 },
  md: { wh: "w-6 h-6", stroke: 2 },
  lg: { wh: "w-10 h-10", stroke: 1.5 },
};

export function Spinner({ size = "md", className }: SpinnerProps) {
  const { wh, stroke } = sizeMap[size];

  return (
    <svg
      className={cn("animate-spin", wh, className)}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="status"
      aria-label="Loading"
    >
      <circle
        className="opacity-20"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth={stroke}
      />
      <path
        d="M12 2a10 10 0 0 1 10 10"
        stroke="url(#spinner-gradient)"
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="spinner-gradient" x1="12" y1="2" x2="22" y2="12">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
    </svg>
  );
}
