"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { Button } from "@/components/ui/Button";
import { BridgeAnimation } from "@/components/migrate/BridgeAnimation";
import { MODEL_META, type AIModel } from "@/lib/types/models";
import { cn } from "@/lib/utils/cn";
import { api } from "@/lib/api-client";

const AVAILABLE_TARGETS: AIModel[] = ["claude", "gemini", "chatgpt", "perplexity"];

export default function MigratePage() {
  const router = useRouter();
  const [source, setSource] = useState<AIModel>("chatgpt");
  const [target, setTarget] = useState<AIModel | null>(null);
  const [elementCount, setElementCount] = useState(0);
  const [connectedModels, setConnectedModels] = useState<string[]>([]);

  // Fetch real element count and connected models
  useEffect(() => {
    async function loadData() {
      try {
        const profile = await api.get<{ totalElements: number; counts: Record<string, number> }>("/api/profile/me");
        setElementCount(profile.totalElements || 0);
      } catch {}

      try {
        const models = await api.get<{ id: string; provider: string; elements_synced: number }[]>("/api/models");
        const connected = models.map((m) => m.provider);
        setConnectedModels(connected);
        // Auto-select the first connected model as source
        if (connected.length > 0) {
          setSource(connected[0] as AIModel);
        }
      } catch {}
    }
    loadData();
  }, []);

  const sourceMeta = MODEL_META[source];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-3xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">BridgeAI</h1>
        <p className="text-sm text-text-secondary">
          Transfer your context between AI models seamlessly
        </p>
      </motion.div>

      {/* Source → Target */}
      <motion.div variants={staggerItem} className="flex items-center gap-4">
        {/* Source card */}
        <div className="flex-1 glass rounded-xl p-6 text-center">
          <span
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-2xl mx-auto mb-3"
            style={{ backgroundColor: sourceMeta.color }}
          >
            {sourceMeta.name[0]}
          </span>
          <p className="text-sm font-semibold text-text-primary">{sourceMeta.name}</p>
          <p className="text-xs text-text-muted mt-1">
            Source ({elementCount} elements)
          </p>
        </div>

        {/* Bridge */}
        <BridgeAnimation
          sourceColor={sourceMeta.color}
          targetColor={target ? MODEL_META[target].color : "#666"}
          active={!!target}
        />

        {/* Target card */}
        <div
          className={cn(
            "flex-1 rounded-xl p-6 text-center transition-all duration-300",
            target ? "glass" : "border-2 border-dashed border-white/[0.08]",
          )}
        >
          {target ? (
            <>
              <span
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-2xl mx-auto mb-3"
                style={{ backgroundColor: MODEL_META[target].color }}
              >
                {MODEL_META[target].name[0]}
              </span>
              <p className="text-sm font-semibold text-text-primary">{MODEL_META[target].name}</p>
              <p className="text-xs text-text-muted mt-1">Target</p>
            </>
          ) : (
            <div className="py-4">
              <p className="text-sm text-text-muted">Select target below</p>
            </div>
          )}
        </div>
      </motion.div>

      {/* Target model grid */}
      <motion.div variants={staggerItem}>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">
          Select Target Model
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {AVAILABLE_TARGETS.filter((m) => m !== source).map((model) => {
            const meta = MODEL_META[model];
            const isSelected = target === model;

            return (
              <motion.button
                key={model}
                whileHover={{ y: -2 }}
                onClick={() => setTarget(model)}
                className={cn(
                  "glass rounded-xl p-4 text-center transition-all duration-200",
                  isSelected && "border-white/[0.15]",
                )}
                style={isSelected ? { boxShadow: `0 0 20px ${meta.color}20` } : undefined}
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold mx-auto mb-2"
                  style={{ backgroundColor: meta.color }}
                >
                  {meta.name[0]}
                </span>
                <p className="text-xs font-medium text-text-primary">{meta.name}</p>
              </motion.button>
            );
          })}
        </div>
      </motion.div>

      {/* CTA */}
      <motion.div variants={staggerItem}>
        <Button
          size="lg"
          className="w-full"
          disabled={!target || elementCount === 0}
          onClick={() => router.push(`/migrate/review?source=${source}&target=${target}`)}
        >
          {elementCount === 0 ? "Import data first to migrate" : "Generate Context Prompt"}
        </Button>
      </motion.div>
    </motion.div>
  );
}
