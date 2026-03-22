"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/* ------------------------------------------------------------------ */
/*  Mock personas                                                      */
/* ------------------------------------------------------------------ */

interface PersonaItem {
  id: string;
  name: string;
  emoji: string;
  accentColor: string;
  ringClass: string;
}

const PERSONAS: PersonaItem[] = [
  {
    id: "work",
    name: "Work",
    emoji: "W",
    accentColor: "#8B5CF6",
    ringClass: "ring-accent-violet",
  },
  {
    id: "personal",
    name: "Personal",
    emoji: "P",
    accentColor: "#3B82F6",
    ringClass: "ring-accent-blue",
  },
  {
    id: "creative",
    name: "Creative",
    emoji: "C",
    accentColor: "#06B6D4",
    ringClass: "ring-accent-cyan",
  },
];

/* ------------------------------------------------------------------ */
/*  PersonaSwitcher FAB                                                */
/* ------------------------------------------------------------------ */

export function PersonaSwitcher() {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState("work");
  const [switching, setSwitching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const active = PERSONAS.find((p) => p.id === activeId) ?? PERSONAS[0];

  // Close on click outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  function handleSwitch(persona: PersonaItem) {
    if (persona.id === activeId) {
      setOpen(false);
      return;
    }
    setSwitching(true);
    setActiveId(persona.id);
    setTimeout(() => {
      setSwitching(false);
      setOpen(false);
    }, 600);
  }

  return (
    <div
      ref={containerRef}
      className="fixed right-6 bottom-6 z-50 flex flex-col items-center gap-2 md:bottom-6 bottom-22"
    >
      {/* Expanded persona list */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.9 }}
            transition={{ type: "spring", damping: 24, stiffness: 280 }}
            className="flex flex-col items-center gap-2 mb-2"
          >
            {/* Create new */}
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * PERSONAS.length }}
              className="w-11 h-11 rounded-full bg-white/[0.06] border border-dashed border-glass-border flex items-center justify-center text-text-muted hover:text-text-secondary hover:border-accent-blue/40 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </motion.button>

            {/* Persona items (reverse so active is closest to FAB) */}
            {[...PERSONAS].reverse().map((persona, i) => (
              <motion.button
                key={persona.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 * i }}
                onClick={() => handleSwitch(persona)}
                className={cn(
                  "group flex items-center gap-2 h-11 pl-1 pr-4 rounded-full transition-colors cursor-pointer",
                  "bg-navy-800 border border-glass-border hover:bg-white/[0.06]",
                  persona.id === activeId && "ring-2",
                  persona.id === activeId && persona.ringClass,
                )}
              >
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
                  style={{ backgroundColor: persona.accentColor + "33" }}
                >
                  {persona.emoji}
                </span>
                <span className="text-sm font-medium text-text-primary whitespace-nowrap">
                  {persona.name}
                </span>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* FAB button */}
      <motion.button
        onClick={() => setOpen((v) => !v)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        animate={
          switching
            ? { scale: [1, 1.15, 1], transition: { duration: 0.6 } }
            : {}
        }
        className={cn(
          "w-14 h-14 rounded-full flex items-center justify-center text-lg font-bold text-white shadow-xl cursor-pointer",
          "ring-[3px] transition-shadow",
          active.ringClass,
          switching && "animate-pulse-sync",
        )}
        style={{ backgroundColor: active.accentColor + "22" }}
      >
        {active.emoji}
      </motion.button>
    </div>
  );
}
