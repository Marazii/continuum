"use client";

import { motion } from "framer-motion";

interface TrendPoint {
  day: string;
  count: number;
}

interface Props {
  data?: TrendPoint[];
}

export function AnomalyTrend({ data = [] }: Props) {
  const maxCount = data.length > 0 ? Math.max(...data.map((d) => d.count)) : 1;

  return (
    <div className="glass rounded-xl p-6">
      <h3 className="text-sm font-semibold text-text-primary mb-4">Anomalies This Week</h3>
      {data.length === 0 ? (
        <p className="text-sm text-text-muted text-center py-8">No anomaly data available</p>
      ) : (
        <div className="flex items-end gap-3 h-32">
          {data.map((d, i) => {
            const height = (d.count / maxCount) * 100;
            const color = d.count >= 6 ? "bg-error/60" : d.count >= 4 ? "bg-warning/60" : "bg-accent-blue/40";
            return (
              <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs text-text-muted">{d.count}</span>
                <motion.div
                  className={`w-full rounded-t-md ${color}`}
                  initial={{ height: 0 }}
                  animate={{ height: `${height}%` }}
                  transition={{ duration: 0.5, delay: i * 0.08 }}
                />
                <span className="text-xs text-text-muted">{d.day}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
