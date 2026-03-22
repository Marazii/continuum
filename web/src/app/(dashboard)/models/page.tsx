"use client";

import { motion } from "framer-motion";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { ModelGrid } from "@/components/models/ModelGrid";
import { FileImportFallback } from "@/components/models/FileImportFallback";

export default function ModelsPage() {
  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-4xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">
          Connected Models
        </h1>
        <p className="text-sm text-text-secondary">
          Manage your AI model connections and sync status
        </p>
      </motion.div>

      <motion.div variants={staggerItem}>
        <ModelGrid />
      </motion.div>

      <motion.div variants={staggerItem}>
        <FileImportFallback />
      </motion.div>
    </motion.div>
  );
}
