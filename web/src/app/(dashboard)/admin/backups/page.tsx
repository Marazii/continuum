"use client";

import { motion } from "framer-motion";
import { HardDrive } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { BackupScheduler } from "@/components/admin/BackupScheduler";

export default function BackupsPage() {
  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-4xl mx-auto space-y-6"
    >
      <motion.div variants={fadeInUp}>
        <div className="flex items-center gap-2 mb-1">
          <HardDrive className="w-5 h-5 text-success" />
          <h1 className="text-2xl font-bold text-text-primary">Backup Management</h1>
        </div>
        <p className="text-sm text-text-secondary">
          Schedule automatic backups and restore from previous snapshots
        </p>
      </motion.div>

      <motion.div variants={staggerItem}>
        <BackupScheduler />
      </motion.div>
    </motion.div>
  );
}
