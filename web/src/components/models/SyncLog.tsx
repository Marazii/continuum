"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, ChevronUp } from "lucide-react";

interface SyncEvent {
  id: string;
  action: string;
  timestamp: string;
}

interface Props {
  modelId: string;
  events?: SyncEvent[];
}

export function SyncLog({ modelId, events = [] }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        Sync history
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            {events.length === 0 ? (
              <p className="mt-2 text-xs text-text-muted">No sync history</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {events.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="text-text-secondary">{event.action}</span>
                    <span className="text-text-muted">{event.timestamp}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
