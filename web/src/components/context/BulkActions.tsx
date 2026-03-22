"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Trash2, ShieldOff, Download, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface Props {
  count: number;
  onDelete: () => void;
  onRedact: () => void;
  onExport: () => void;
  onClear: () => void;
}

export function BulkActions({ count, onDelete, onRedact, onExport, onClear }: Props) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 20, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 glass rounded-xl px-5 py-3 flex items-center gap-4 shadow-2xl shadow-black/40"
        >
          <span className="text-sm text-text-primary font-medium">
            {count} selected
          </span>

          <div className="w-px h-5 bg-white/10" />

          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            className="text-error/70 hover:text-error"
            onClick={onDelete}
          >
            Delete
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ShieldOff className="w-3.5 h-3.5" />}
            onClick={onRedact}
          >
            Redact
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Download className="w-3.5 h-3.5" />}
            onClick={onExport}
          >
            Export
          </Button>

          <button
            onClick={onClear}
            className="p-1.5 rounded-lg hover:bg-white/[0.06] text-text-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
