"use client";

import { motion } from "framer-motion";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { PrivacyGauge } from "@/components/privacy/PrivacyGauge";
import { ConsentTimeline } from "@/components/privacy/ConsentTimeline";
import { usePrivacyTimeline } from "@/lib/hooks/usePrivacyTimeline";

export default function PrivacyPage() {
  const { data: timeline } = usePrivacyTimeline();

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-3xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">Privacy & Consent</h1>
        <p className="text-sm text-text-secondary">
          Track what data was shared, when, and with which models.
        </p>
      </motion.div>

      <motion.div variants={staggerItem} className="glass rounded-xl p-6 flex justify-center">
        <PrivacyGauge score={0} />
      </motion.div>

      <motion.div variants={staggerItem}>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-4">
          Consent Timeline
          {timeline && ` (${timeline.total} events)`}
        </h2>
        <ConsentTimeline />
      </motion.div>
    </motion.div>
  );
}
