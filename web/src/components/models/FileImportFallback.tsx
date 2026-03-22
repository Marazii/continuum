"use client";

import { useState, useRef, useCallback } from "react";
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
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "glass rounded-xl p-6 transition-all duration-200",
        dragging && "border-accent-blue/40 bg-accent-blue/5",
      )}
    >
      <div
        onClick={() => inputRef.current?.click()}
        className={cn(
          "rounded-lg border-2 border-dashed p-5 text-center cursor-pointer transition-colors",
          dragging ? "border-accent-blue/50" : "border-white/10 hover:border-white/20",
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
            <Button size="sm" onClick={(e) => { e.stopPropagation(); handleImport(); }} loading={loading}>
              Import
            </Button>
          </div>
        ) : (
          <>
            <Upload className="w-5 h-5 text-text-muted mx-auto mb-2" />
            <p className="text-sm text-text-secondary">
              Have a conversation export? Import it here.
            </p>
            <p className="text-xs text-text-muted mt-1">
              Supports ChatGPT, Claude, and Gemini exports (.json)
            </p>
          </>
        )}
      </div>
    </div>
  );
}
