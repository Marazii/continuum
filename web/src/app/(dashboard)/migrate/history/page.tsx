"use client";

import { motion } from "framer-motion";
import { ArrowRight, History } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { MODEL_META } from "@/lib/types/models";
import { useRelaySessions } from "@/lib/hooks/useMigration";
import { SkeletonTable } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useRouter } from "next/navigation";

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs} hour${diffHrs > 1 ? "s" : ""} ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  return `${Math.floor(diffDays / 7)} week${Math.floor(diffDays / 7) > 1 ? "s" : ""} ago`;
}

export default function MigrationHistoryPage() {
  const router = useRouter();
  const { data: apiData, isLoading } = useRelaySessions();

  const history = apiData?.sessions
    ? apiData.sessions.map((s) => ({
        id: s.id,
        source: s.source_model,
        target: s.target_model,
        date: formatRelativeDate(s.created_at),
        score: s.status === "completed" ? 100 : s.status === "failed" ? 0 : 50,
        status: s.status,
        duration: s.duration_ms ? `${(s.duration_ms / 1000).toFixed(1)}s` : "—",
      }))
    : [];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-3xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">Migration History</h1>
        <p className="text-sm text-text-secondary">
          Past context transfers between your AI models
        </p>
      </motion.div>

      {isLoading && <SkeletonTable rows={3} />}

      {!isLoading && history.length === 0 && (
        <EmptyState
          icon={History}
          title="No migrations yet"
          description="Once you transfer context between AI models, your migration history will appear here."
          actionLabel="Start Migration"
          onAction={() => router.push("/migrate")}
        />
      )}

      {!isLoading && history.length > 0 && (
        <motion.div variants={staggerContainer} className="space-y-3">
          {history.map((migration: { id: string; source: string; target: string; date: string; score: number; status: string; duration: string }) => {
            const srcMeta = MODEL_META[migration.source as keyof typeof MODEL_META];
            const tgtMeta = MODEL_META[migration.target as keyof typeof MODEL_META];
            if (!srcMeta || !tgtMeta) return null;
            const scoreColor = migration.score >= 80 ? "text-success" : migration.score >= 60 ? "text-warning" : "text-error";

            return (
              <motion.div
                key={migration.id}
                variants={staggerItem}
                className="glass rounded-xl p-5 flex items-center gap-4"
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shrink-0"
                  style={{ backgroundColor: srcMeta.color }}
                >
                  {srcMeta.name[0]}
                </span>

                <ArrowRight className="w-4 h-4 text-text-muted shrink-0" />

                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shrink-0"
                  style={{ backgroundColor: tgtMeta.color }}
                >
                  {tgtMeta.name[0]}
                </span>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-text-primary">
                    {srcMeta.name} to {tgtMeta.name}
                  </p>
                  <p className="text-xs text-text-muted">{migration.date}</p>
                </div>

                <div className="text-right shrink-0">
                  <p className={`text-sm font-bold ${migration.status === 'generated' || migration.status === 'completed' ? 'text-success' : migration.status === 'failed' ? 'text-error' : 'text-warning'}`}>
                    {migration.status === 'generated' ? '✓ Generated' : migration.status === 'completed' ? '✓ Complete' : migration.status === 'failed' ? '✗ Failed' : 'In Progress'}
                  </p>
                  <p className="text-xs text-text-muted">{migration.date}</p>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.div>
  );
}
