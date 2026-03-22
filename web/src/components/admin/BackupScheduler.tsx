"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Calendar, Clock, HardDrive, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils/cn";

interface Backup {
  id: string;
  date: string;
  size: string;
  status: "completed" | "in_progress" | "failed";
  employees: number;
}

interface Props {
  backups?: Backup[];
}

export function BackupScheduler({ backups = [] }: Props) {
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly">("daily");
  const [retention, setRetention] = useState("30");

  const statusBadge = (status: Backup["status"]) => {
    if (status === "completed") return <Badge variant="status" value="completed" />;
    if (status === "in_progress") return <Badge variant="status" value="syncing" />;
    return <Badge variant="status" value="failed" />;
  };

  return (
    <div className="space-y-6">
      {/* Schedule Config */}
      <div className="glass rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <Clock className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-semibold text-text-primary">Backup Schedule</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-text-muted block mb-2">Frequency</label>
            <div className="flex gap-2">
              {(["daily", "weekly", "monthly"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFrequency(f)}
                  className={cn(
                    "px-4 py-2 rounded-lg text-sm capitalize transition-all",
                    frequency === f
                      ? "bg-accent-blue/20 text-accent-blue border border-accent-blue/30"
                      : "glass text-text-secondary hover:text-text-primary",
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-text-muted block mb-2">Retention (days)</label>
            <select
              value={retention}
              onChange={(e) => setRetention(e.target.value)}
              className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent-blue/40"
            >
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="365">1 year</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <Calendar className="w-3.5 h-3.5" />
            <span>Configure backup schedule above</span>
          </div>
          <Button size="sm">Save Schedule</Button>
        </div>
      </div>

      {/* Backup History */}
      <div className="glass rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <HardDrive className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-semibold text-text-primary">Backup History</h2>
        </div>

        {backups.length === 0 ? (
          <p className="text-sm text-text-muted text-center py-6">No backups yet</p>
        ) : (
          <div className="space-y-2 overflow-x-auto">
            <div className="grid grid-cols-[140px_80px_80px_80px_100px] sm:grid-cols-[1fr_80px_80px_80px_100px] min-w-[500px] gap-3 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
              <span>Date</span>
              <span>Size</span>
              <span>Status</span>
              <span>Scope</span>
              <span></span>
            </div>

            {backups.map((backup, i) => (
              <motion.div
                key={backup.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="grid grid-cols-[140px_80px_80px_80px_100px] sm:grid-cols-[1fr_80px_80px_80px_100px] min-w-[500px] gap-3 items-center px-4 py-3 rounded-lg hover:bg-white/[0.02] transition-colors"
              >
                <span className="text-sm text-text-primary">{backup.date}</span>
                <span className="text-sm text-text-secondary">{backup.size}</span>
                {statusBadge(backup.status)}
                <span className="text-xs text-text-muted">{backup.employees} employees</span>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  disabled={backup.status !== "completed"}
                >
                  Restore
                </Button>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
