"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Trash2, ShieldOff, FileText, Search } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { staggerContainer, staggerItem } from "@/lib/utils/animations";
import { InlineEditor } from "./InlineEditor";
import { SensitivityBadge } from "./SensitivityBadge";
import { SourcePanel } from "./SourcePanel";
import { RedactDialog } from "./RedactDialog";
import { BulkActions } from "./BulkActions";
import { Input } from "@/components/ui/Input";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  useEditElement,
  useDeleteElement,
  useRedactElement,
} from "@/lib/hooks/useContextInventory";
import type { LMEFDimension } from "@/lib/types/lmef";

type Sensitivity = "health" | "political" | "financial" | "relationships" | "religious" | "none";

interface ContextElement {
  id: string;
  key: string;
  value: string;
  sourceModel: string;
  extractedAt: string;
  sensitivity: Sensitivity;
  confidence: number;
  category: string;
  sourceExcerpt: string;
}

interface Props {
  dimension: LMEFDimension;
  elements?: ContextElement[];
}

export function ContextTable({ dimension, elements = [] }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceElement, setSourceElement] = useState<ContextElement | null>(null);
  const [redactElement, setRedactElement] = useState<ContextElement | null>(null);

  const editMutation = useEditElement();
  const deleteMutation = useDeleteElement();
  const redactMutation = useRedactElement();

  const filtered = elements.filter(
    (el) =>
      el.key.toLowerCase().includes(searchQuery.toLowerCase()) ||
      el.value.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const grouped = filtered.reduce<Record<string, ContextElement[]>>((acc, el) => {
    (acc[el.category] ??= []).push(el);
    return acc;
  }, {});

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((el) => el.id)));
    }
  }

  return (
    <div className="space-y-4">
      {/* Search bar */}
      <Input
        placeholder="Search elements..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        leftIcon={<Search className="w-4 h-4" />}
      />

      {/* Table */}
      <div className="glass rounded-xl overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[32px_1fr_1fr_120px_100px_80px] gap-3 px-4 py-3 border-b border-white/[0.06] text-xs font-medium text-text-muted">
          <div>
            <input
              type="checkbox"
              checked={selected.size === filtered.length && filtered.length > 0}
              onChange={toggleAll}
              className="rounded border-white/20 bg-white/[0.04]"
            />
          </div>
          <div>Element</div>
          <div>Value</div>
          <div>Source</div>
          <div>Sensitivity</div>
          <div>Actions</div>
        </div>

        {/* Grouped rows */}
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category}>
              <div className="px-4 py-2 bg-white/[0.015]">
                <span className="text-xs font-medium text-text-muted uppercase tracking-wider">
                  {category}
                </span>
              </div>
              {items.map((el) => (
                <motion.div
                  key={el.id}
                  variants={staggerItem}
                  className={cn(
                    "grid grid-cols-[32px_1fr_1fr_120px_100px_80px] gap-3 px-4 py-3 border-b border-white/[0.03] items-center",
                    "hover:bg-white/[0.02] transition-colors",
                    selected.has(el.id) && "bg-accent-blue/5",
                  )}
                >
                  <div>
                    <input
                      type="checkbox"
                      checked={selected.has(el.id)}
                      onChange={() => toggleSelect(el.id)}
                      className="rounded border-white/20 bg-white/[0.04]"
                    />
                  </div>
                  <div className="text-sm font-medium text-text-primary truncate">
                    {el.key}
                  </div>
                  <div>
                    <InlineEditor
                      value={el.value}
                      onSave={(v) => editMutation.mutate({ id: el.id, value: v })}
                    />
                  </div>
                  <div className="text-xs text-text-secondary">{el.sourceModel}</div>
                  <div>
                    <SensitivityBadge sensitivity={el.sensitivity} />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setSourceElement(el)}
                      className="p-1 rounded hover:bg-white/[0.06] text-text-muted hover:text-text-secondary transition-colors"
                      title="View source"
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setRedactElement(el)}
                      className="p-1 rounded hover:bg-warning/10 text-text-muted hover:text-warning transition-colors"
                      title="Redact"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(el.id)}
                      className="p-1 rounded hover:bg-error/10 text-text-muted hover:text-error transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          ))}
        </motion.div>

        {filtered.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-text-muted">
            {elements.length === 0
              ? "No context elements extracted yet"
              : "No elements found"}
          </div>
        )}
      </div>

      {/* Source panel */}
      <SourcePanel
        open={!!sourceElement}
        onClose={() => setSourceElement(null)}
        element={sourceElement ?? undefined}
      />

      {/* Redact dialog */}
      {redactElement && (
        <RedactDialog
          open={!!redactElement}
          onClose={() => setRedactElement(null)}
          elementKey={redactElement.key}
          onConfirm={() => {
            redactMutation.mutate(redactElement.id);
            setRedactElement(null);
          }}
        />
      )}

      {/* Bulk actions */}
      <BulkActions
        count={selected.size}
        onDelete={() => {
          selected.forEach((id) => deleteMutation.mutate(id));
          setSelected(new Set());
        }}
        onRedact={() => {
          selected.forEach((id) => redactMutation.mutate(id));
          setSelected(new Set());
        }}
        onExport={() => console.log("bulk export", selected)}
        onClear={() => setSelected(new Set())}
      />
    </div>
  );
}
