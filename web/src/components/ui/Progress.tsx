"use client";

import { cn } from "@/lib/utils/cn";

/* ======== Linear Progress ======== */

interface LinearProgressProps {
  value?: number;
  indeterminate?: boolean;
  className?: string;
}

export function LinearProgress({
  value = 0,
  indeterminate = false,
  className,
}: LinearProgressProps) {
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]",
        className,
      )}
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full bg-gradient-to-r from-accent-blue to-accent-violet",
          indeterminate && "animate-indeterminate",
        )}
        style={
          indeterminate
            ? { width: "40%" }
            : { width: `${clamped}%`, transition: "width 0.4s ease" }
        }
      />

      {/* Indeterminate animation via inline style tag — scoped to this component */}
      {indeterminate && (
        <style>{`
          @keyframes indeterminate-bar {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(350%); }
          }
          .animate-indeterminate {
            animation: indeterminate-bar 1.6s cubic-bezier(0.65, 0, 0.35, 1) infinite;
          }
        `}</style>
      )}
    </div>
  );
}

/* ======== Circular Progress ======== */

type CircularSize = "sm" | "md" | "lg";

interface CircularProgressProps {
  value?: number;
  indeterminate?: boolean;
  size?: CircularSize;
  className?: string;
}

const circularSizeMap: Record<CircularSize, { px: number; strokeWidth: number }> = {
  sm: { px: 16, strokeWidth: 2.5 },
  md: { px: 24, strokeWidth: 2 },
  lg: { px: 40, strokeWidth: 2 },
};

export function CircularProgress({
  value = 0,
  indeterminate = false,
  size = "md",
  className,
}: CircularProgressProps) {
  const { px, strokeWidth } = circularSizeMap[size];
  const radius = (px - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <svg
      width={px}
      height={px}
      viewBox={`0 0 ${px} ${px}`}
      className={cn(indeterminate && "animate-spin-slow", className)}
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {/* Track */}
      <circle
        cx={px / 2}
        cy={px / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="opacity-10"
      />
      {/* Fill */}
      <circle
        cx={px / 2}
        cy={px / 2}
        r={radius}
        fill="none"
        stroke="url(#circular-gradient)"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={indeterminate ? circumference * 0.75 : dashOffset}
        style={{
          transition: indeterminate ? "none" : "stroke-dashoffset 0.4s ease",
          transform: "rotate(-90deg)",
          transformOrigin: "center",
        }}
      />
      <defs>
        <linearGradient id="circular-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
    </svg>
  );
}
