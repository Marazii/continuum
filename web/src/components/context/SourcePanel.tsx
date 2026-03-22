"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { slideInFromRight } from "@/lib/utils/animations";

interface Props {
  open: boolean;
  onClose: () => void;
  element?: {
    key: string;
    value: string;
    sourceModel: string;
    sourceExcerpt: string;
    extractedAt: string;
    confidence: number;
  };
}

export function SourcePanel({ open, onClose, element }: Props) {
  return (
    <AnimatePresence>
      {open && element && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
          />
          <motion.div
            variants={slideInFromRight}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed right-0 top-0 bottom-0 w-full max-w-md z-50 glass border-l border-white/[0.08] overflow-y-auto"
          >
            <div className="p-6">
              {/* Header */}
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-semibold text-text-primary">
                  Source Attribution
                </h3>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-white/[0.06] text-text-muted transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Element info */}
              <div className="glass rounded-lg p-4 mb-6">
                <p className="text-xs text-text-muted mb-1">Element</p>
                <p className="text-sm font-medium text-text-primary">{element.key}</p>
                <p className="text-sm text-text-secondary mt-1">{element.value}</p>
              </div>

              {/* Source details */}
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-muted">Source Model</span>
                  <span className="text-text-primary font-medium">{element.sourceModel}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-muted">Extracted</span>
                  <span className="text-text-primary">{element.extractedAt}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-muted">Confidence</span>
                  <span className="text-text-primary">{Math.round(element.confidence * 100)}%</span>
                </div>
              </div>

              {/* Source conversation excerpt */}
              <div className="mt-6">
                <div className="flex items-center gap-2 mb-3">
                  <MessageSquare className="w-4 h-4 text-text-muted" />
                  <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                    Original Conversation
                  </h4>
                </div>
                <div className="rounded-lg bg-white/[0.02] border border-white/[0.06] p-4">
                  <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                    {element.sourceExcerpt}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
