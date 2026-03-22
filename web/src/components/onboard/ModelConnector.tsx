"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { staggerContainer, staggerItem } from "@/lib/utils/animations";
import { MODEL_META, type AIModel } from "@/lib/types/models";
import { ApiKeyModal } from "./ApiKeyModal";
import { FileImportFallback } from "./FileImportFallback";

const ALL_MODELS: AIModel[] = ["chatgpt", "claude", "gemini", "perplexity"];

interface Props {
  onComplete: (models: AIModel[]) => void;
}

export function ModelConnector({ onComplete }: Props) {
  const [connected, setConnected] = useState<Set<AIModel>>(new Set());
  const [modalModel, setModalModel] = useState<AIModel | null>(null);
  const [showImport, setShowImport] = useState(false);

  function handleConnected(model: AIModel) {
    setConnected((prev) => new Set(prev).add(model));
    setModalModel(null);
  }

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="flex flex-col items-center"
    >
      <motion.h1
        variants={staggerItem}
        className="text-2xl md:text-3xl font-bold text-text-primary text-center mb-2"
      >
        Connect your AI models
      </motion.h1>
      <motion.p
        variants={staggerItem}
        className="text-text-secondary text-center max-w-md mb-10"
      >
        Sign in to your AI accounts &mdash; we&apos;ll keep them in sync, always.
      </motion.p>

      {/* Model cards grid */}
      <motion.div
        variants={staggerContainer}
        className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-lg"
      >
        {ALL_MODELS.map((model) => {
          const meta = MODEL_META[model];
          const isConnected = connected.has(model);

          return (
            <motion.div
              key={model}
              variants={staggerItem}
              whileHover={{ y: -2 }}
              transition={{ duration: 0.2 }}
              className={cn(
                "glass rounded-xl p-5 flex flex-col items-center text-center transition-all duration-300",
                isConnected && "border-success/30",
              )}
              style={
                isConnected
                  ? { boxShadow: `0 0 20px ${meta.color}22, 0 0 40px ${meta.color}11` }
                  : undefined
              }
            >
              {/* Model icon */}
              <div className="relative mb-3">
                <span
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-xl"
                  style={{ backgroundColor: meta.color }}
                >
                  {meta.name[0]}
                </span>
                {isConnected && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-success flex items-center justify-center"
                  >
                    <Check className="w-3 h-3 text-white" />
                  </motion.span>
                )}
              </div>

              <h3 className="text-sm font-semibold text-text-primary mb-1">
                {meta.name}
              </h3>

              {isConnected ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse-sync" />
                  <span className="text-xs text-success">Connected</span>
                </div>
              ) : (
                <>
                  <p className="text-xs text-text-muted mb-3 leading-relaxed">
                    Conversations, memories, preferences &mdash; synced live
                  </p>
                  <Button
                    size="sm"
                    onClick={() => setModalModel(model)}
                  >
                    Connect
                  </Button>
                </>
              )}
            </motion.div>
          );
        })}
      </motion.div>

      {/* Continue button */}
      <motion.div variants={staggerItem} className="mt-8 w-full max-w-lg">
        <Button
          size="lg"
          className="w-full"
          disabled={connected.size === 0}
          onClick={() => onComplete(Array.from(connected))}
        >
          Continue
          {connected.size > 0 && (
            <span className="ml-1 text-white/60">
              ({connected.size} model{connected.size > 1 ? "s" : ""} connected)
            </span>
          )}
        </Button>
      </motion.div>

      {/* File import fallback */}
      <motion.div variants={staggerItem} className="mt-6 text-center">
        {showImport ? (
          <FileImportFallback />
        ) : (
          <button
            onClick={() => setShowImport(true)}
            className="text-xs text-text-muted hover:text-accent-blue transition-colors"
          >
            Don&apos;t have an API key? Import a conversation export instead
          </button>
        )}
      </motion.div>

      {/* API key modal */}
      {modalModel && (
        <ApiKeyModal
          model={modalModel}
          open={!!modalModel}
          onClose={() => setModalModel(null)}
          onConnected={() => handleConnected(modalModel)}
        />
      )}
    </motion.div>
  );
}
