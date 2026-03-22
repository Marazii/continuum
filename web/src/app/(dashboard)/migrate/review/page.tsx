"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  Zap,
  Key,
  AlertCircle,
  MessageSquare,
} from "lucide-react";
import {
  fadeInUp,
  staggerContainer,
  staggerItem,
} from "@/lib/utils/animations";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api-client";
import { MODEL_META, type AIModel } from "@/lib/types/models";

interface ProfileData {
  totalElements: number;
  counts: Record<string, number>;
}

interface BridgeKeys {
  keys: Record<string, { last4: string; status: string }>;
}

interface BridgeResult {
  id: string;
  status: string;
  new_elements: number;
  total_elements: number;
  duration_ms: number;
  extraction_preview: string;
  target_response: string;
  context_prompt: string;
}

interface MemoryPromptResult {
  prompt: string;
  target_model: string;
  element_count: number;
}

const TARGET_URLS: Record<string, string> = {
  claude: "https://claude.ai/new",
  chatgpt: "https://chat.openai.com/",
  gemini: "https://gemini.google.com/app",
  perplexity: "https://www.perplexity.ai/",
};

type MigrationMode = "auto" | "manual";

export default function MigrateReviewPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [profileData, setProfileData] = useState<ProfileData | null>(null);
  const [apiKeys, setApiKeys] = useState<BridgeKeys | null>(null);
  const [mode, setMode] = useState<MigrationMode | null>(null);

  // Manual flow state
  const [generating, setGenerating] = useState(false);
  const [contextPrompt, setContextPrompt] = useState<string | null>(null);
  const [manualElementCount, setManualElementCount] = useState(0);
  const [copied, setCopied] = useState(false);

  // Auto flow state
  const [migrating, setMigrating] = useState(false);
  const [bridgeResult, setBridgeResult] = useState<BridgeResult | null>(null);
  const [currentStep, setCurrentStep] = useState(0);

  // Memory injection state
  const [memoryPrompt, setMemoryPrompt] = useState<string | null>(null);
  const [memoryPromptLoading, setMemoryPromptLoading] = useState(false);
  const [memoryCopied, setMemoryCopied] = useState(false);

  const [error, setError] = useState("");

  const source = (searchParams.get("source") || "chatgpt") as AIModel;
  const target = (searchParams.get("target") || "claude") as AIModel;
  const sourceMeta = MODEL_META[source];
  const targetMeta = MODEL_META[target];

  useEffect(() => {
    async function load() {
      try {
        const profile = await api.get<ProfileData>("/api/profile/me");
        setProfileData(profile);
      } catch {}

      try {
        const keys = await api.get<BridgeKeys>("/api/bridge/keys");
        setApiKeys(keys);
      } catch {}
    }
    load();
  }, []);

  const hasSourceKey = !!apiKeys?.keys?.[source];
  const hasTargetKey = !!apiKeys?.keys?.[target];
  const canAutomate = hasSourceKey && hasTargetKey;

  // --- Auto migration ---
  async function handleAutoMigrate() {
    setMode("auto");
    setMigrating(true);
    setError("");
    setCurrentStep(1);

    try {
      const token = api.tokens.get();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";

      // Simulate step progression while waiting
      const stepTimer = setInterval(() => {
        setCurrentStep((s) => Math.min(s + 1, 4));
      }, 3000);

      const res = await fetch(`${baseUrl}/api/bridge/migrate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ sourceModel: source, targetModel: target }),
      });

      clearInterval(stepTimer);

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Migration failed (${res.status})`);
      }

      const result: BridgeResult = await res.json();
      setCurrentStep(5);
      setBridgeResult(result);

      // Automatically fetch the memory injection prompt for the target model
      try {
        setMemoryPromptLoading(true);
        const memRes = await fetch(`${baseUrl}/api/bridge/memory-prompt?model=${target}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (memRes.ok) {
          const memData: MemoryPromptResult = await memRes.json();
          setMemoryPrompt(memData.prompt);
        }
      } catch {} finally {
        setMemoryPromptLoading(false);
      }
    } catch (err: any) {
      setError(err?.message ?? "Migration failed");
      setMode(null);
      setCurrentStep(0);
    } finally {
      setMigrating(false);
    }
  }

  // --- Manual generation ---
  async function handleManualGenerate() {
    setMode("manual");
    setGenerating(true);
    setError("");

    try {
      const token = api.tokens.get();
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
      const res = await fetch(`${baseUrl}/api/relay/handoff`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ sourceModel: source, targetModel: target }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to generate (${res.status})`);
      }

      const result = await res.json();
      setContextPrompt(result.context_prompt);
      setManualElementCount(result.elements_count);
    } catch (err: any) {
      setError(err?.message ?? "Failed to generate context prompt");
      setMode(null);
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    if (!contextPrompt) return;
    try {
      await navigator.clipboard.writeText(contextPrompt);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = contextPrompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleCopyMemoryPrompt() {
    if (!memoryPrompt) return;
    try {
      await navigator.clipboard.writeText(memoryPrompt);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = memoryPrompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setMemoryCopied(true);
    setTimeout(() => setMemoryCopied(false), 2000);
  }

  const dimensionLabels: Record<string, string> = {
    factual: "Factual Profile",
    reasoning: "Reasoning Style",
    communication: "Communication",
    knowledge: "Knowledge Graph",
    emotional: "Emotional Fingerprint",
  };

  const STEPS = [
    { label: "Extract", desc: `Asking ${sourceMeta.name} for memories...` },
    { label: "Parse", desc: "Parsing structured context..." },
    { label: "Merge", desc: "Merging with your LMEF profile..." },
    { label: "Inject", desc: `Sending context to ${targetMeta.name}...` },
    { label: "Verify", desc: `${targetMeta.name} confirming data received...` },
  ];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-3xl mx-auto space-y-6"
    >
      <motion.div variants={fadeInUp}>
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-text-muted hover:text-text-secondary transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h1 className="text-2xl font-bold text-text-primary mb-1">
          BridgeAI Migration
        </h1>
        <p className="text-sm text-text-secondary">
          Transfer your identity from {sourceMeta.name} to {targetMeta.name}
        </p>
      </motion.div>

      {/* Source → Target */}
      <motion.div
        variants={staggerItem}
        className="glass rounded-xl p-4 flex items-center justify-center gap-4"
      >
        <div className="flex items-center gap-2">
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm"
            style={{ backgroundColor: sourceMeta.color }}
          >
            {sourceMeta.name[0]}
          </span>
          <div>
            <span className="text-sm font-medium text-text-primary">{sourceMeta.name}</span>
            {hasSourceKey && (
              <span className="ml-1.5 text-[10px] text-success">
                <Key className="w-3 h-3 inline" /> Key
              </span>
            )}
          </div>
        </div>
        <ArrowRight className="w-5 h-5 text-text-muted" />
        <div className="flex items-center gap-2">
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm"
            style={{ backgroundColor: targetMeta.color }}
          >
            {targetMeta.name[0]}
          </span>
          <div>
            <span className="text-sm font-medium text-text-primary">{targetMeta.name}</span>
            {hasTargetKey && (
              <span className="ml-1.5 text-[10px] text-success">
                <Key className="w-3 h-3 inline" /> Key
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {/* Error */}
      {error && (
        <div className="rounded-lg bg-error/10 border border-error/20 px-3 py-2 text-sm text-error">
          {error}
        </div>
      )}

      {/* ---- Mode Selection (before any action) ---- */}
      {!mode && !bridgeResult && !contextPrompt && (
        <>
          <motion.div variants={staggerItem} className="space-y-3">
            {/* Auto option */}
            <button
              onClick={handleAutoMigrate}
              disabled={!canAutomate || !profileData || profileData.totalElements === 0}
              className={`w-full rounded-xl border p-5 text-left transition-all group ${
                canAutomate
                  ? "border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] hover:border-accent-blue/30"
                  : "border-white/[0.04] bg-white/[0.01] opacity-50 cursor-not-allowed"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-lg bg-accent-blue/10 flex items-center justify-center shrink-0 mt-0.5">
                  <Zap className="w-5 h-5 text-accent-blue" />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-text-primary">
                    Automatic Migration
                  </p>
                  <p className="text-xs text-text-muted mt-1">
                    Uses API keys to extract memories from {sourceMeta.name}, merge with your profile, and send to {targetMeta.name}. No copy-paste needed.
                  </p>
                  {!canAutomate && (
                    <div className="flex items-center gap-1.5 mt-2 text-xs text-warning">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {!hasSourceKey && !hasTargetKey
                        ? `API keys needed for both ${sourceMeta.name} and ${targetMeta.name}`
                        : !hasSourceKey
                          ? `API key needed for ${sourceMeta.name}`
                          : `API key needed for ${targetMeta.name}`
                      }
                      <button
                        onClick={(e) => { e.stopPropagation(); router.push("/models"); }}
                        className="text-accent-blue hover:underline ml-1"
                      >
                        Add keys
                      </button>
                    </div>
                  )}
                </div>
                {canAutomate && (
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-accent-blue transition-colors mt-1" />
                )}
              </div>
            </button>

            {/* Manual option */}
            <button
              onClick={handleManualGenerate}
              disabled={!profileData || profileData.totalElements === 0}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/[0.15] p-5 text-left transition-all group"
            >
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-lg bg-accent-violet/10 flex items-center justify-center shrink-0 mt-0.5">
                  <Copy className="w-5 h-5 text-accent-violet" />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-text-primary">
                    Manual Migration
                  </p>
                  <p className="text-xs text-text-muted mt-1">
                    Generates a context prompt from your profile. Copy and paste it into {targetMeta.name}.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-secondary transition-colors mt-1" />
              </div>
            </button>
          </motion.div>

          {/* Elements summary */}
          {profileData && profileData.totalElements > 0 && (
            <motion.div variants={staggerItem} className="glass rounded-xl p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">
                Context Elements Available
              </h2>
              <div className="flex items-center gap-6">
                {Object.entries(profileData.counts).map(([dim, count]) => (
                  <div key={dim} className="text-center flex-1">
                    <p className="text-lg font-bold text-success">{count}</p>
                    <p className="text-xs text-text-muted">{dimensionLabels[dim] || dim}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-white/[0.06] text-center">
                <p className="text-sm text-text-primary font-semibold">
                  {profileData.totalElements} total elements
                </p>
              </div>
            </motion.div>
          )}
        </>
      )}

      {/* ---- Auto Migration: Progress Steps ---- */}
      {mode === "auto" && migrating && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-xl p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-text-primary">Migration in Progress</h2>
          <div className="space-y-3">
            {STEPS.map((step, i) => {
              const stepNum = i + 1;
              const isActive = currentStep === stepNum;
              const isDone = currentStep > stepNum;
              return (
                <div key={i} className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-all ${
                      isDone
                        ? "bg-success/20 text-success"
                        : isActive
                          ? "bg-accent-blue/20 text-accent-blue animate-pulse"
                          : "bg-white/[0.06] text-text-muted"
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : stepNum}
                  </span>
                  <div>
                    <p className={`text-sm font-medium ${isDone ? "text-success" : isActive ? "text-text-primary" : "text-text-muted"}`}>
                      {step.label}
                    </p>
                    {isActive && (
                      <p className="text-xs text-text-secondary">{step.desc}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ---- Auto Migration: Result ---- */}
      {mode === "auto" && bridgeResult && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {/* Success header */}
          <div className="glass rounded-xl p-5 flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-success/20 flex items-center justify-center">
              <Check className="w-6 h-6 text-success" />
            </span>
            <div>
              <p className="text-sm font-bold text-text-primary">
                Profile Updated — One More Step!
              </p>
              <p className="text-xs text-text-secondary">
                {bridgeResult.new_elements} new elements extracted from {sourceMeta.name} and saved to your Continuum profile.
              </p>
            </div>
          </div>

          {/* IMPORTANT: Memory injection step */}
          <div className="rounded-xl border-2 border-accent-blue/30 bg-accent-blue/[0.03] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-lg bg-accent-blue/10 flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5 text-accent-blue" />
              </span>
              <div>
                <p className="text-sm font-bold text-text-primary">
                  Save to {targetMeta.name}&apos;s Memory
                </p>
                <p className="text-xs text-text-secondary mt-1">
                  AI APIs are stateless — they don&apos;t write to the chat interface&apos;s memory.
                  To make {targetMeta.name} actually remember your context in future conversations,
                  paste the prompt below into a new chat on{" "}
                  <span className="text-text-primary font-medium">
                    {target === "claude" ? "claude.ai" : target === "chatgpt" ? "chat.openai.com" : target === "gemini" ? "gemini.google.com" : targetMeta.name}
                  </span>.
                </p>
              </div>
            </div>

            {memoryPromptLoading && (
              <div className="flex items-center gap-2 text-xs text-text-muted py-4 justify-center">
                <div className="w-4 h-4 rounded-full border-2 border-accent-blue/20 border-t-accent-blue animate-spin" />
                Generating memory prompt...
              </div>
            )}

            {memoryPrompt && (
              <>
                <div className="rounded-lg bg-bg-primary/60 border border-white/[0.06] overflow-hidden">
                  <div className="p-3 max-h-48 overflow-y-auto">
                    <pre className="text-xs text-text-secondary whitespace-pre-wrap font-sans leading-relaxed">
                      {memoryPrompt.slice(0, 600)}
                      {memoryPrompt.length > 600 && (
                        <span className="text-text-muted">
                          {"\n"}... ({memoryPrompt.length - 600} more characters)
                        </span>
                      )}
                    </pre>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Button size="sm" onClick={handleCopyMemoryPrompt}>
                    {memoryCopied ? (
                      <><Check className="w-4 h-4 mr-1.5" /> Copied!</>
                    ) : (
                      <><Copy className="w-4 h-4 mr-1.5" /> Copy Memory Prompt</>
                    )}
                  </Button>
                  {TARGET_URLS[target] && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => window.open(TARGET_URLS[target], "_blank")}
                    >
                      <ExternalLink className="w-4 h-4 mr-1.5" />
                      Open {targetMeta.name}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* What happened — collapsed details */}
          <details className="glass rounded-xl overflow-hidden group">
            <summary className="px-4 py-3 cursor-pointer text-xs font-semibold text-text-muted uppercase tracking-wider hover:text-text-secondary transition-colors flex items-center justify-between">
              What Happened
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-open:rotate-90" />
            </summary>
            <div className="px-4 pb-4 space-y-3">
              <ul className="space-y-1.5 text-sm text-text-secondary">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  Extracted memories from {sourceMeta.name} via API ({bridgeResult.new_elements} new facts)
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  Merged with your Continuum profile ({bridgeResult.total_elements} total elements)
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  Verified {targetMeta.name} can read the context (API test passed)
                </li>
                <li className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                  API calls are stateless — paste the memory prompt above to persist in {targetMeta.name}&apos;s chat memory
                </li>
              </ul>

              {/* Verification response (collapsed) */}
              {bridgeResult.target_response && (
                <details className="rounded-lg border border-white/[0.06] overflow-hidden">
                  <summary className="px-3 py-2 cursor-pointer text-xs text-text-muted hover:text-text-secondary transition-colors">
                    {targetMeta.name}&apos;s API verification response
                  </summary>
                  <div className="p-3 border-t border-white/[0.06] max-h-48 overflow-y-auto">
                    <pre className="text-xs text-text-secondary whitespace-pre-wrap font-sans leading-relaxed">
                      {bridgeResult.target_response}
                    </pre>
                  </div>
                </details>
              )}
            </div>
          </details>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <Button size="sm" onClick={() => router.push("/context")}>
              View Updated Profile
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/migrate/history")}
            >
              Migration History
            </Button>
          </div>
        </motion.div>
      )}

      {/* ---- Manual Migration: Generating ---- */}
      {mode === "manual" && generating && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="glass rounded-xl p-8 flex flex-col items-center"
        >
          <div className="w-12 h-12 rounded-full border-[3px] border-accent-blue/20 border-t-accent-blue animate-spin mb-4" />
          <p className="text-sm font-medium text-text-primary">Generating context prompt...</p>
        </motion.div>
      )}

      {/* ---- Manual Migration: Result ---- */}
      {mode === "manual" && contextPrompt && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="glass rounded-xl p-4 flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-success" />
            </span>
            <div>
              <p className="text-sm font-semibold text-text-primary">Context prompt ready!</p>
              <p className="text-xs text-text-secondary">
                {manualElementCount} elements from your profile
              </p>
            </div>
          </div>

          <div className="glass rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                Your Context Prompt
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-blue/10 hover:bg-accent-blue/20 text-accent-blue text-xs font-medium transition-colors"
              >
                {copied ? (
                  <><Check className="w-3.5 h-3.5" /> Copied!</>
                ) : (
                  <><Copy className="w-3.5 h-3.5" /> Copy to Clipboard</>
                )}
              </button>
            </div>
            <div className="p-4 max-h-96 overflow-y-auto">
              <pre className="text-sm text-text-secondary whitespace-pre-wrap font-sans leading-relaxed">
                {contextPrompt}
              </pre>
            </div>
          </div>

          <div className="glass rounded-xl p-5">
            <h2 className="text-sm font-semibold text-text-primary mb-3">Next Step</h2>
            <p className="text-sm text-text-secondary mb-4">
              Copy the prompt above and paste it as your first message in a new {targetMeta.name} conversation.
            </p>
            <div className="flex items-center gap-3">
              <Button size="sm" onClick={handleCopy}>
                {copied ? <><Check className="w-4 h-4 mr-1.5" /> Copied!</> : <><Copy className="w-4 h-4 mr-1.5" /> Copy Prompt</>}
              </Button>
              {TARGET_URLS[target] && (
                <Button variant="ghost" size="sm" onClick={() => window.open(TARGET_URLS[target], "_blank")}>
                  <ExternalLink className="w-4 h-4 mr-1.5" />
                  Open {targetMeta.name}
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
