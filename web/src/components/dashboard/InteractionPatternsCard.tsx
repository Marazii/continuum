"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";

interface InteractionPatterns {
  total_conversations: number;
  total_messages: number;
  avg_message_length: number;
  question_ratio: number;
  most_active_topics: string[];
}

interface InteractionPatternsCardProps {
  patterns?: InteractionPatterns;
  totalElements?: number;
}

export function InteractionPatternsCard({ patterns, totalElements = 0 }: InteractionPatternsCardProps) {
  // If no patterns data, estimate from totalElements
  const data = patterns ?? {
    total_conversations: Math.max(1, Math.round(totalElements / 12)),
    total_messages: totalElements,
    avg_message_length: 0,
    question_ratio: 0,
    most_active_topics: [],
  };

  const isEstimated = !patterns;

  const stats = [
    { label: "Conversations", value: data.total_conversations },
    { label: "Messages", value: data.total_messages },
    {
      label: "Avg Length",
      value: data.avg_message_length > 0 ? `${data.avg_message_length} chars` : "—",
    },
    {
      label: "Question Ratio",
      value: data.question_ratio > 0 ? `${Math.round(data.question_ratio * 100)}%` : "—",
    },
  ];

  return (
    <Card padding="lg">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-text-primary">Interaction Patterns</h3>
          {isEstimated && (
            <span className="text-[10px] text-text-muted bg-white/[0.04] rounded-full px-2 py-0.5">
              Estimated
            </span>
          )}
        </div>

        {/* Stat grid */}
        <div className="grid grid-cols-2 gap-3">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1 + i * 0.08, duration: 0.3 }}
              className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-4 py-3"
            >
              <p className="text-lg font-semibold text-text-primary">{s.value}</p>
              <p className="text-[11px] text-text-muted mt-0.5">{s.label}</p>
            </motion.div>
          ))}
        </div>

        {/* Active topics */}
        {data.most_active_topics && data.most_active_topics.length > 0 && (
          <div className="mt-5">
            <p className="text-xs text-text-muted mb-2">Most Active Topics</p>
            <div className="flex flex-wrap gap-1.5">
              {data.most_active_topics.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-accent-cyan/10 text-accent-cyan"
                >
                  {topic}
                </span>
              ))}
            </div>
          </div>
        )}

        {isEstimated && totalElements === 0 && (
          <p className="mt-4 text-xs text-text-muted italic text-center">
            Upload conversations to see detailed interaction statistics
          </p>
        )}
      </motion.div>
    </Card>
  );
}
