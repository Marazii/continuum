"use client";

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { DimensionTabs } from "@/components/context/DimensionTabs";
import { ContextTable } from "@/components/context/ContextTable";
import { PrivacyGauge } from "@/components/privacy/PrivacyGauge";
import { useMyProfile } from "@/lib/hooks/useMyProfile";
import type { LMEFDimension } from "@/lib/types/lmef";
import { Loader2 } from "lucide-react";
import Link from "next/link";

export default function ContextPage() {
  const [dimension, setDimension] = useState<LMEFDimension>("factual");
  const { data: profileData, isLoading } = useMyProfile();

  // Transform profile elements into the format ContextTable expects
  const elements = useMemo(() => {
    if (!profileData?.elements) return [];
    return profileData.elements
      .filter((el) => el.dimension === dimension)
      .map((el) => ({
        id: el.id,
        key: el.key,
        value: el.value,
        sourceModel: el.source || "Unknown",
        extractedAt: profileData.profile?.updated_at ?? new Date().toISOString(),
        sensitivity: "none" as const,
        confidence: 0.8,
        category: el.category.replace(/^\w/, (c) => c.toUpperCase()),
        sourceExcerpt: "",
      }));
  }, [profileData, dimension]);

  const counts = useMemo(() => {
    return profileData?.counts ?? {
      factual: 0,
      reasoning: 0,
      communication: 0,
      knowledge: 0,
      emotional: 0,
    };
  }, [profileData]);

  const totalElements = profileData?.totalElements ?? 0;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-6xl mx-auto space-y-8"
    >
      {/* Header */}
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">ContextGuard</h1>
        <p className="text-sm text-text-secondary">
          See everything AI knows about you. Edit, delete, or redact any element.
        </p>
      </motion.div>

      {/* Privacy overview */}
      <motion.div
        variants={staggerItem}
        className="glass rounded-xl p-6 flex flex-col md:flex-row items-center gap-8"
      >
        <PrivacyGauge score={totalElements > 0 ? Math.min(85, 40 + totalElements) : 0} />
        <div className="flex-1 space-y-3 w-full">
          {totalElements > 0 ? (
            <div className="space-y-2">
              <p className="text-sm text-text-primary font-medium">
                {totalElements} context elements extracted across 5 dimensions
              </p>
              <p className="text-xs text-text-secondary">
                Your LMEF profile captures your AI interaction patterns, preferences, and knowledge.
                Review and manage individual elements below.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-text-primary font-medium">No profile data yet</p>
              <p className="text-xs text-text-secondary">
                Connect a model and upload your conversation export to build your identity profile.
              </p>
              <Link
                href="/models"
                className="inline-block text-xs text-accent-blue hover:underline mt-1"
              >
                Go to Connected Models →
              </Link>
            </div>
          )}
        </div>
      </motion.div>

      {/* Loading state */}
      {isLoading && (
        <motion.div variants={staggerItem} className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 text-accent-blue animate-spin" />
          <span className="ml-2 text-sm text-text-muted">Loading your profile...</span>
        </motion.div>
      )}

      {/* Dimension tabs + Table */}
      {!isLoading && (
        <motion.div variants={staggerItem} className="flex flex-col lg:flex-row gap-6">
          <div className="lg:w-52 shrink-0">
            <DimensionTabs active={dimension} onChange={setDimension} counts={counts} />
          </div>
          <div className="flex-1 min-w-0">
            <ContextTable dimension={dimension} elements={elements} />
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
