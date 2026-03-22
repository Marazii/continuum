"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Eye,
  EyeOff,
  Key,
  ChevronDown,
  ChevronUp,
  Check,
  ExternalLink,
  Upload,
  FileJson,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { Dialog, DialogHeader, DialogBody, DialogFooter } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { MODEL_META, type AIModel, type ConnectedModel } from "@/lib/types/models";
import { useSyncExtraction } from "@/lib/hooks/useExtraction";
import { api } from "@/lib/api-client";

// Steps: pick method → (apikey: enter key → validate → upload file) or (import: upload file) → extracting → done
type Step = "pick" | "apikey-input" | "apikey-validating" | "upload" | "extracting" | "done";

interface Props {
  model: AIModel;
  open: boolean;
  onClose: () => void;
  onConnected: (connection: ConnectedModel) => void;
}

export function ConnectModelDialog({ model, open, onClose, onConnected }: Props) {
  const [step, setStep] = useState<Step>("pick");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [savedConnectionId, setSavedConnectionId] = useState<string | null>(null);
  const [savedConnection, setSavedConnection] = useState<ConnectedModel | null>(null);
  const [extractionStats, setExtractionStats] = useState<{
    conversations: number;
    signals: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const meta = MODEL_META[model];

  const syncExtraction = useSyncExtraction();

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const jsonFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      if (files[i].name.endsWith(".json")) {
        jsonFiles.push(files[i]);
      }
    }

    if (jsonFiles.length === 0) {
      setError("Please select JSON file(s) from your data export.");
      return;
    }

    setError("");
    setSelectedFiles(jsonFiles);
  }

  // Step: validate & save API key, then move to file upload
  async function handleApiKeyValidate() {
    if (!apiKey.trim()) return;
    setError("");
    setStep("apikey-validating");

    try {
      const token = api.tokens.get();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";

      const res = await fetch(`${baseUrl}/api/models/connect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ provider: model, api_key: apiKey }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.details || body.error || `Validation failed (${res.status})`);
      }

      const data = await res.json();
      setSavedConnectionId(data.id);

      // Key is valid & saved — move to file upload step (optional)
      setStep("upload");

      // Also notify parent that model is connected (key saved)
      // so it shows as connected even if user skips file upload
      const connection: ConnectedModel = {
        id: data.id,
        model,
        display_name: meta.name,
        connection_method: "api_key",
        api_key_last4: apiKey.slice(-4),
        status: "connected",
        last_sync_at: data.last_sync_at ?? new Date().toISOString(),
        elements_synced: data.elements_synced ?? 0,
        created_at: data.created_at ?? new Date().toISOString(),
      };
      // Store so we can fire onConnected if they skip upload
      setSavedConnection(connection);
    } catch (err: any) {
      setError(err?.message ?? "Could not validate API key.");
      setStep("apikey-input");
    }
  }

  // Step: extract data from uploaded file(s)
  async function handleExtract() {
    if (selectedFiles.length === 0) return;
    setError("");
    setStep("extracting");

    try {
      const result = await syncExtraction.mutateAsync(selectedFiles.length === 1 ? selectedFiles[0] : selectedFiles);

      setExtractionStats({
        conversations: result.extraction.conversationCount,
        signals: result.extraction.signalCount,
      });

      // Update the model connection's element count on the backend
      if (savedConnectionId) {
        try {
          const token = api.tokens.get();
          const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
          await fetch(`${baseUrl}/api/models/${savedConnectionId}/sync-count`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ elements_synced: result.extraction.signalCount }),
          });
        } catch {
          // Non-critical
        }
      }

      setStep("done");

      const connection: ConnectedModel = {
        id: savedConnectionId ?? result.profileId ?? crypto.randomUUID(),
        model,
        display_name: meta.name,
        connection_method: "api_key",
        api_key_last4: apiKey ? apiKey.slice(-4) : undefined,
        status: "connected",
        last_sync_at: new Date().toISOString(),
        elements_synced: result.extraction.signalCount,
        created_at: new Date().toISOString(),
      };

      setTimeout(() => {
        onConnected(connection);
        onClose();
        resetState();
      }, 2500);
    } catch (err: any) {
      setError(err?.message ?? "Extraction failed. Please check your export file.");
      setStep("upload");
    }
  }

  // Direct import flow (no API key)
  async function handleDirectImport() {
    if (selectedFiles.length === 0) return;
    setError("");
    setStep("extracting");

    try {
      const result = await syncExtraction.mutateAsync(selectedFiles.length === 1 ? selectedFiles[0] : selectedFiles);

      setExtractionStats({
        conversations: result.extraction.conversationCount,
        signals: result.extraction.signalCount,
      });
      setStep("done");

      const connection: ConnectedModel = {
        id: result.profileId ?? crypto.randomUUID(),
        model,
        display_name: meta.name,
        connection_method: "api_key",
        status: "connected",
        last_sync_at: new Date().toISOString(),
        elements_synced: result.extraction.signalCount,
        created_at: new Date().toISOString(),
      };

      setTimeout(() => {
        onConnected(connection);
        onClose();
        resetState();
      }, 2500);
    } catch (err: any) {
      setError(err?.message ?? "Extraction failed. Please check your export file.");
      setStep("upload");
    }
  }

  function resetState() {
    setStep("pick");
    setApiKey("");
    setShowKey(false);
    setShowHelp(false);
    setSelectedFiles([]);
    setSavedConnectionId(null);
    setSavedConnection(null);
    setExtractionStats(null);
    setError("");
  }

  // Skip file upload — just mark connected with API key only
  function handleSkipUpload() {
    if (savedConnection) {
      onConnected(savedConnection);
    }
    onClose();
    resetState();
  }

  // --- Export guide content ---
  function renderExportGuide() {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowHelp(!showHelp)}
          className="flex items-center gap-1.5 text-xs text-accent-blue hover:text-accent-blue/80 transition-colors"
        >
          {showHelp ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          How to export your {meta.name} data
        </button>
        <AnimatePresence>
          {showHelp && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden text-xs text-text-secondary pl-1 space-y-1"
            >
              {model === "chatgpt" ? (
                <>
                  <p>1. Go to <span className="text-text-primary">Settings &rarr; Data Controls</span> in ChatGPT</p>
                  <p>2. Click <span className="text-text-primary">&quot;Export data&quot;</span></p>
                  <p>3. You&apos;ll get an email with a download link</p>
                  <p>4. Download and unzip the file</p>
                  <p>5. Select <span className="text-text-primary">all JSON files</span> from the folder (conversations, user, etc.)</p>
                </>
              ) : model === "claude" ? (
                <>
                  <p>1. Go to <span className="text-text-primary">Settings</span> in Claude</p>
                  <p>2. Scroll to <span className="text-text-primary">&quot;Export data&quot;</span></p>
                  <p>3. Download your conversation data</p>
                  <p>4. Upload the JSON file here</p>
                </>
              ) : (
                <>
                  <p>1. Visit the {meta.name} settings page</p>
                  <p>2. Look for a &quot;Data Export&quot; or &quot;Download my data&quot; option</p>
                  <p>3. Export your conversations as JSON</p>
                  <p>4. Upload the file here</p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  // --- File upload zone ---
  function renderFileUploadZone() {
    const totalSize = selectedFiles.reduce((sum, f) => sum + f.size, 0);

    return (
      <>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          multiple
          onChange={handleFileSelect}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "w-full rounded-xl border-2 border-dashed p-6 transition-all text-center",
            selectedFiles.length > 0
              ? "border-success/40 bg-success/5"
              : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.15] hover:bg-white/[0.04]",
          )}
        >
          {selectedFiles.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-2 mb-1">
                <FileJson className="w-6 h-6 text-success" />
                <p className="text-sm text-text-primary font-medium">
                  {selectedFiles.length} file{selectedFiles.length > 1 ? "s" : ""} selected
                </p>
              </div>
              <div className="space-y-1">
                {selectedFiles.map((f, i) => (
                  <p key={i} className="text-xs text-text-muted font-mono">
                    {f.name} <span className="text-text-muted/60">({(f.size / 1024).toFixed(0)} KB)</span>
                  </p>
                ))}
              </div>
              <p className="text-xs text-text-muted mt-1">
                {(totalSize / 1024 / 1024).toFixed(1)} MB total — Click to change
              </p>
            </div>
          ) : (
            <>
              <Upload className="w-8 h-8 text-text-muted mx-auto mb-2" />
              <p className="text-sm text-text-primary font-medium">
                Upload your {meta.name} export
              </p>
              <p className="text-xs text-text-muted mt-1">
                Select all JSON files from your data export (conversations, memories, projects, etc.)
              </p>
            </>
          )}
        </button>
      </>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        // If key was saved but user closed without uploading, still mark connected
        if (savedConnection) {
          onConnected(savedConnection);
        }
        onClose();
        resetState();
      }}
    >
      <DialogHeader>
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-lg"
            style={{ backgroundColor: meta.color }}
          >
            {meta.name[0]}
          </span>
          <div>
            <h2 className="text-lg font-semibold text-text-primary">
              Connect {meta.name}
            </h2>
            <p className="text-xs text-text-secondary">
              {step === "pick" && "Choose how to connect"}
              {step === "apikey-input" && "Step 1 of 2 — Validate your API key"}
              {step === "apikey-validating" && "Validating your API key..."}
              {step === "upload" && (savedConnectionId ? "Step 2 of 2 — Upload your data export" : "Upload your data export")}
              {step === "extracting" && "Analyzing your conversations..."}
              {step === "done" && "Connection complete!"}
            </p>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-4">
        {error && (
          <div className="rounded-lg bg-error/10 border border-error/20 px-3 py-2 text-sm text-error">
            {error}
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* ---- Step: Pick connection method ---- */}
          {step === "pick" && (
            <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <button
                onClick={() => setStep("apikey-input")}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/[0.15] p-4 text-left transition-all group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-lg bg-accent-blue/10 flex items-center justify-center">
                    <Key className="w-5 h-5 text-accent-blue" />
                  </span>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-text-primary">Connect with API Key</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      Validate your key, then import your data export
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-secondary transition-colors" />
                </div>
              </button>

              <button
                onClick={() => {
                  setSavedConnectionId(null);
                  setStep("upload");
                }}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/[0.15] p-4 text-left transition-all group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-lg bg-accent-violet/10 flex items-center justify-center">
                    <Upload className="w-5 h-5 text-accent-violet" />
                  </span>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-text-primary">Import Data Export</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      Upload your {meta.name} conversations.json directly
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-secondary transition-colors" />
                </div>
              </button>
            </motion.div>
          )}

          {/* ---- Step: Enter API key ---- */}
          {step === "apikey-input" && (
            <motion.div key="apikey" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <Input
                label="API Key"
                type={showKey ? "text" : "password"}
                placeholder={model === "chatgpt" ? "sk-..." : model === "claude" ? "sk-ant-..." : "Enter your API key"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                leftIcon={<Key className="w-4 h-4" />}
                rightIcon={
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowKey(!showKey)}
                    className="text-text-muted hover:text-text-secondary transition-colors"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />
              <p className="text-xs text-text-muted">
                We&apos;ll verify this key works with the {meta.name} API, then ask you to upload your data export so we can build your identity profile.
              </p>
            </motion.div>
          )}

          {/* ---- Step: Validating API key (spinner) ---- */}
          {step === "apikey-validating" && (
            <motion.div key="validating" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center py-8">
              <Loader2 className="w-8 h-8 text-accent-blue animate-spin mb-3" />
              <p className="text-sm text-text-primary font-medium">Validating API key with {meta.name}...</p>
              <p className="text-xs text-text-muted mt-1">This will only take a moment</p>
            </motion.div>
          )}

          {/* ---- Step: Upload data export ---- */}
          {step === "upload" && (
            <motion.div key="upload" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              {savedConnectionId && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 rounded-lg bg-success/10 border border-success/20 px-3 py-2">
                    <Check className="w-4 h-4 text-success shrink-0" />
                    <p className="text-xs text-success">
                      API key verified and saved! Optionally upload your data export for a richer profile.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSkipUpload}
                    className="text-xs text-accent-blue hover:text-accent-blue/80 transition-colors underline underline-offset-2"
                  >
                    Skip — just use the API key (you can import data later)
                  </button>
                </div>
              )}

              {renderFileUploadZone()}
              {renderExportGuide()}
            </motion.div>
          )}

          {/* ---- Step: Extracting ---- */}
          {step === "extracting" && (
            <motion.div key="extracting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center py-8">
              <div className="relative mb-4">
                <div className="w-16 h-16 rounded-full border-[3px] border-accent-blue/20 border-t-accent-blue animate-spin" />
                <FileJson className="w-6 h-6 text-accent-blue absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <p className="text-sm text-text-primary font-medium">Extracting your identity data...</p>
              <p className="text-xs text-text-muted mt-1">
                Analyzing conversations, preferences, and patterns
              </p>
            </motion.div>
          )}

          {/* ---- Step: Done ---- */}
          {step === "done" && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center py-6">
              <span className="w-14 h-14 rounded-full bg-success/20 flex items-center justify-center mb-3">
                <Check className="w-7 h-7 text-success" />
              </span>
              <p className="text-sm font-semibold text-text-primary">
                {meta.name} connected!
              </p>
              {extractionStats && (
                <p className="text-xs text-text-muted mt-1">
                  Extracted {extractionStats.signals} data points from{" "}
                  {extractionStats.conversations} conversations
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </DialogBody>

      {/* ---- Footer actions per step ---- */}
      {step !== "done" && step !== "apikey-validating" && step !== "extracting" && (
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              if (step === "pick") {
                onClose();
                resetState();
              } else {
                // Go back
                setError("");
                if (step === "apikey-input") setStep("pick");
                else if (step === "upload" && savedConnectionId) setStep("apikey-input");
                else if (step === "upload") setStep("pick");
              }
            }}
            size="sm"
          >
            {step === "pick" ? "Cancel" : "Back"}
          </Button>

          {step === "apikey-input" && (
            <Button onClick={handleApiKeyValidate} disabled={!apiKey.trim()} size="sm">
              Validate Key
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          )}

          {step === "upload" && (
            <Button
              onClick={savedConnectionId ? handleExtract : handleDirectImport}
              disabled={selectedFiles.length === 0}
              size="sm"
            >
              <Upload className="w-4 h-4 mr-1.5" />
              Extract Identity
            </Button>
          )}
        </DialogFooter>
      )}
    </Dialog>
  );
}
