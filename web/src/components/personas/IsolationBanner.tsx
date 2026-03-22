"use client";

import { useState } from "react";
import { Lock, ChevronDown, ChevronUp } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  keyId: string;
  namespace: string;
}

export function IsolationBanner({ keyId, namespace }: Props) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl bg-success/5 border border-success/15 p-4">
      <div className="flex items-center gap-3">
        <Lock className="w-4 h-4 text-success shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-success">
            Cryptographically Isolated
          </p>
          <p className="text-xs text-text-secondary mt-0.5">
            This persona&apos;s data is encrypted with a unique key and cannot bleed into other personas.
          </p>
        </div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="p-1 rounded-lg hover:bg-white/[0.06] text-text-muted transition-colors"
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 border-t border-success/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-muted">Encryption Key</span>
                <code className="text-text-secondary bg-white/[0.04] px-2 py-0.5 rounded font-mono">
                  {keyId}
                </code>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-muted">Namespace</span>
                <code className="text-text-secondary bg-white/[0.04] px-2 py-0.5 rounded font-mono">
                  {namespace}
                </code>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
