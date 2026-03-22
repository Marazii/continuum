"use client";

import { motion } from "framer-motion";
import { AlertTriangle } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { AnomalyCard, type Anomaly } from "@/components/admin/AnomalyCard";
import { AnomalyTrend } from "@/components/admin/AnomalyTrend";

export default function AnomaliesPage() {
  // TODO: wire to real anomaly API
  const anomalies: Anomaly[] = [];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-4xl mx-auto space-y-6"
    >
      <motion.div variants={fadeInUp}>
        <div className="flex items-center gap-2 mb-1">
          <AlertTriangle className="w-5 h-5 text-warning" />
          <h1 className="text-2xl font-bold text-text-primary">Anomaly Detection</h1>
        </div>
        <p className="text-sm text-text-secondary">
          Review and investigate suspicious activity across your organization
        </p>
      </motion.div>

      <motion.div variants={staggerItem}>
        <AnomalyTrend />
      </motion.div>

      <motion.div variants={staggerItem} className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          Recent Alerts ({anomalies.length})
        </h2>
        {anomalies.length === 0 ? (
          <div className="glass rounded-xl p-8 text-center">
            <AlertTriangle className="w-8 h-8 text-text-muted mx-auto mb-3" />
            <p className="text-sm text-text-muted">No anomalies detected</p>
            <p className="text-xs text-text-muted mt-1">
              The system will flag suspicious activity automatically.
            </p>
          </div>
        ) : (
          anomalies.map((anomaly, i) => (
            <AnomalyCard key={anomaly.id} anomaly={anomaly} index={i} />
          ))
        )}
      </motion.div>
    </motion.div>
  );
}
