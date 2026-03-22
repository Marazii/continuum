"use client";

import React from "react";

interface ScoreGaugeProps {
  score: number;
  computedAt: string;
}

function getColor(score: number): string {
  if (score <= 33) return "#22c55e";
  if (score <= 66) return "#f59e0b";
  return "#ef4444";
}

function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function ScoreGauge({ score, computedAt }: ScoreGaugeProps): JSX.Element {
  const clampedScore = Math.max(0, Math.min(100, score));
  const color = getColor(clampedScore);

  // SVG circle parameters
  const size = 200;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  // Background ring is full circle
  // Foreground ring represents score proportion, drawn clockwise from top
  const progressOffset = circumference - (clampedScore / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          aria-label={`Exposure score gauge showing ${clampedScore} out of 100`}
          role="img"
        >
          {/* Background track */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth={strokeWidth}
          />
          {/* Progress arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={progressOffset}
            strokeLinecap="round"
            transform={`rotate(-90 ${center} ${center})`}
            style={{ transition: "stroke-dashoffset 0.6s ease, stroke 0.4s ease" }}
          />
        </svg>

        {/* Centered score text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="text-5xl font-bold leading-none"
            style={{ color }}
            aria-hidden="true"
          >
            {clampedScore}
          </span>
          <span className="text-sm font-medium text-gray-500 mt-1">/ 100</span>
        </div>
      </div>

      {/* Labels below the gauge */}
      <div className="flex flex-col items-center gap-1">
        <span className="text-base font-semibold text-gray-700">Exposure Score</span>
        <span className="text-xs text-gray-400">
          Computed: {formatTimestamp(computedAt)}
        </span>
      </div>
    </div>
  );
}