"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { CategoryScore } from "../types/privacy";

interface CategoryBreakdownChartProps {
  breakdown: CategoryScore[];
}

function getBarColor(score: number): string {
  if (score <= 33) return "#22c55e";
  if (score <= 66) return "#f59e0b";
  return "#ef4444";
}

function capitalize(str: string): string {
  if (!str) return str;
  return str
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: CategoryScore;
    value: number;
  }>;
  label?: string;
}

function CustomTooltip({ active, payload }: CustomTooltipProps): JSX.Element | null {
  if (!active || !payload || payload.length === 0) return null;

  const data = payload[0].payload;

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-sm">
      <p className="font-semibold text-gray-900 mb-1">{capitalize(data.category)}</p>
      <p className="text-gray-700">
        <span className="font-medium">Score:</span>{" "}
        <span
          style={{ color: getBarColor(data.score) }}
          className="font-bold"
        >
          {data.score}
        </span>
        <span className="text-gray-500"> / 100</span>
      </p>
      <p className="text-gray-700">
        <span className="font-medium">Elements:</span>{" "}
        <span className="font-bold">{data.element_count}</span>
      </p>
    </div>
  );
}

interface CustomYAxisTickProps {
  x?: number;
  y?: number;
  payload?: {
    value: string;
  };
}

function CustomYAxisTick({ x, y, payload }: CustomYAxisTickProps): JSX.Element {
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={4}
        textAnchor="end"
        fill="#6b7280"
        fontSize={13}
        fontFamily="inherit"
      >
        {capitalize(payload?.value ?? "")}
      </text>
    </g>
  );
}

export default function CategoryBreakdownChart({
  breakdown,
}: CategoryBreakdownChartProps): JSX.Element {
  if (!breakdown || breakdown.length === 0) {
    return (
      <div className="flex items-center justify-center py-8">
        <p className="text-gray-500 text-sm">No category data available.</p>
      </div>
    );
  }

  const chartHeight = Math.max(breakdown.length * 48, 150);

  const sortedBreakdown = [...breakdown].sort((a, b) => b.score - a.score);

  return (
    <div className="w-full">
      <h3 className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">
        Category Breakdown
      </h3>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          data={sortedBreakdown}
          layout="vertical"
          margin={{ top: 4, right: 32, left: 8, bottom: 4 }}
          barCategoryGap="30%"
        >
          <CartesianGrid
            strokeDasharray="3 3"
            horizontal={false}
            stroke="#e5e7eb"
          />
          <XAxis
            type="number"
            domain={[0, 100]}
            tickCount={6}
            tick={{ fontSize: 12, fill: "#9ca3af" }}
            axisLine={{ stroke: "#e5e7eb" }}
            tickLine={false}
            aria-label="Score axis (0 to 100)"
          />
          <YAxis
            type="category"
            dataKey="category"
            width={120}
            tick={<CustomYAxisTick />}
            axisLine={false}
            tickLine={false}
            aria-label="Category axis"
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ fill: "#f3f4f6" }}
          />
          <Bar
            dataKey="score"
            radius={[0, 4, 4, 0]}
            maxBarSize={28}
            aria-label="Category score bar"
          >
            {sortedBreakdown.map((entry, index) => (
              <Cell
                key={`cell-${index}-${entry.category}`}
                fill={getBarColor(entry.score)}
                aria-label={`${capitalize(entry.category)}: ${entry.score}`}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="flex items-center gap-4 mt-3 justify-end">
        <span className="flex items-center gap-1.5 text-xs text-gray-500">
          <span
            className="inline-block w-3 h-3 rounded-sm"
            style={{ backgroundColor: "#22c55e" }}
            aria-hidden="true"
          />
          Low (≤33)
        </span>
        <span className="flex items-center gap-1.5 text-xs text-gray-500">
          <span
            className="inline-block w-3 h-3 rounded-sm"
            style={{ backgroundColor: "#f59e0b" }}
            aria-hidden="true"
          />
          Medium (≤66)
        </span>
        <span className="flex items-center gap-1.5 text-xs text-gray-500">
          <span
            className="inline-block w-3 h-3 rounded-sm"
            style={{ backgroundColor: "#ef4444" }}
            aria-hidden="true"
          />
          High (&gt;66)
        </span>
      </div>
    </div>
  );
}