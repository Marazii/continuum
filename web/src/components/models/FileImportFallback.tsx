"use client";

import { useState, useRef, useCallback } from "react";
import { Upload, X, FileJson, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { api } from "@/lib/api-client";
import { useQueryClient } from "@tanstack/react-query";

export function FileImportFallback() {
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const handleFile = useCallback((f: File) => {
    if (f.type === "application/json" || f.name.endsWith(".json") || f.name.endsWith(".zip")) {
      setFiles(prev => [...prev, f]);
      setResult(null);
    }
  }, []);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    for (let i = 0; i < e.dataTransfer.files.length; i++) {
      handleFile(e.dataTransfer.files[i]);
    }
  }

  async function handleImport() {
    if (files.length === 0) return;
    setLoading(true);
    setResult(null);
    try {
      const formData = new FormData();
      for (const f of files) {
        formData.append("conversations", f);
      }
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/extract/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${api.tokens.get()}`,
          "ngrok-skip-browser-warning": "true",
        },
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.profileId) {
        setResult({
          success: true,
          message: `Extracted ${data.extraction?.signalCount ?? 0} data points from ${data.extraction?.conversationCount ?? 0} conversations.${data.enrichmentStarted ? ' AI enrichment running in background...' : ''}`,
        });
        setFiles([]);
        queryClient.invalidateQueries({ queryKey: ["myProfile"] });
      } else {
        setResult({ success: false, message: data.error || "Extraction failed" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Upload failed" });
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
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              for (let i = 0; i < e.target.files.length; i++) {
                handleFile(e.target.files[i]);
              }
            }
          }}
        />

        {files.length > 0 ? (
          <div className="space-y-2">
            {files.map((f, i) => (
              <div key={i} className="flex items-center justify-center gap-2">
                <FileJson className="w-4 h-4 text-accent-blue" />
                <span className="text-sm text-text-primary">{f.name}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); setFiles(prev => prev.filter((_, j) => j !== i)); }}
                  className="text-text-muted hover:text-error transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <Button size="sm" onClick={(e) => { e.stopPropagation(); handleImport(); }} loading={loading}>
              {loading ? "Extracting..." : `Import ${files.length} file${files.length > 1 ? 's' : ''}`}
            </Button>
          </div>
        ) : (
          <>
            <Upload className="w-5 h-5 text-text-muted mx-auto mb-2" />
            <p className="text-sm text-text-secondary">
              Import or re-import a conversation export
            </p>
            <p className="text-xs text-text-muted mt-1">
              Supports ChatGPT, Claude, and Gemini exports (.json) — even if already connected via API key
            </p>
          </>
        )}
      </div>

      {result && (
        <div className={cn(
          "mt-3 flex items-start gap-2 text-sm rounded-lg px-3 py-2",
          result.success ? "bg-success/10 text-success" : "bg-error/10 text-error",
        )}>
          {result.success ? <CheckCircle className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
          <span>{result.message}</span>
        </div>
      )}
    </div>
  );
}
