"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, X, Pencil } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface Props {
  value: string;
  onSave: (value: string) => void;
  className?: string;
}

export function InlineEditor({ value, onSave, className }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  function handleSave() {
    if (draft.trim() && draft !== value) {
      onSave(draft.trim());
    }
    setEditing(false);
  }

  function handleCancel() {
    setDraft(value);
    setEditing(false);
  }

  if (editing) {
    return (
      <motion.div
        initial={{ opacity: 0.8 }}
        animate={{ opacity: 1 }}
        className="flex items-center gap-1.5"
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
            if (e.key === "Escape") handleCancel();
          }}
          className={cn(
            "flex-1 h-7 px-2 text-sm rounded-md bg-white/[0.06] border border-accent-blue/40 text-text-primary",
            "focus:outline-none focus:ring-1 focus:ring-accent-blue/30",
            className,
          )}
        />
        <button
          onClick={handleSave}
          className="p-1 rounded-md hover:bg-success/10 text-success transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleCancel}
          className="p-1 rounded-md hover:bg-error/10 text-text-muted hover:text-error transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </motion.div>
    );
  }

  return (
    <span
      className={cn(
        "group inline-flex items-center gap-1.5 cursor-pointer hover:text-text-primary transition-colors",
        className,
      )}
      onClick={() => setEditing(true)}
    >
      <span className="text-sm text-text-secondary">{value}</span>
      <Pencil className="w-3 h-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
    </span>
  );
}
