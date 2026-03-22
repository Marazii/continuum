"use client";

import { useState, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Upload, X, FileJson } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

export function FileImportFallback() {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((f: File) => {
    if (f.type === "application/json" || f.name.endsWith(".json")) {
      setFile(f);
    }
  }, []);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }

  async function handleImport() {
    if (!file) return;
    setLoading(true);
    try {
      // In production: const formData = new FormData(); formData.append('file', file);
      // await api.post('/api/extract', formData);
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="w-full max-w-lg overflow-hidden"
    >
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "mt-3 rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-all duration-200",
          dragging
            ? "border-accent-blue/50 bg-accent-blue/5"
            : "border-white/10 hover:border-white/20 bg-white/[0.02]",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />

        {file ? (
          <div className="flex items-center justify-center gap-3">
            <FileJson className="w-5 h-5 text-accent-blue" />
            <span className="text-sm text-text-primary">{file.name}</span>
            <button
              onClick={(e) => { e.stopPropagation(); setFile(null); }}
              className="text-text-muted hover:text-error transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <Upload className="w-6 h-6 text-text-muted mx-auto mb-2" />
            <p className="text-sm text-text-secondary">
              Drop your ChatGPT or Claude export (.json)
            </p>
            <p className="text-xs text-text-muted mt-1">
              Supports ChatGPT, Claude, and Gemini exports
            </p>
          </>
        )}
      </div>

      {file && (
        <Button
          size="sm"
          onClick={handleImport}
          loading={loading}
          className="mt-3 w-full"
        >
          Import Conversation
        </Button>
      )}
    </motion.div>
  );
}
