"use client";

import { useState } from "react";
import { Eye, EyeOff, ChevronDown, ChevronUp, Key } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Dialog, DialogHeader, DialogBody, DialogFooter } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { MODEL_META, type AIModel } from "@/lib/types/models";

interface Props {
  model: AIModel;
  open: boolean;
  onClose: () => void;
  onConnected: () => void;
}

const HELP_GUIDES: Record<AIModel, string[]> = {
  chatgpt: [
    "Go to platform.openai.com and sign in",
    "Click your profile icon, then \"View API keys\"",
    "Click \"Create new secret key\"",
    "Copy the key and paste it below",
  ],
  claude: [
    "Go to console.anthropic.com and sign in",
    "Navigate to Settings > API Keys",
    "Click \"Create Key\"",
    "Copy the key and paste it below",
  ],
  gemini: [
    "Go to aistudio.google.com",
    "Click \"Get API key\" in the top navigation",
    "Create a key for a new or existing project",
    "Copy the key and paste it below",
  ],
  perplexity: [
    "Go to perplexity.ai/settings/api",
    "Click \"Generate\" under API Keys",
    "Copy the key and paste it below",
  ],
};

export function ApiKeyModal({ model, open, onClose, onConnected }: Props) {
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const meta = MODEL_META[model];

  async function handleConnect() {
    if (!apiKey.trim()) return;
    setError("");
    setLoading(true);
    try {
      // In production: await api.post('/api/models/connect', { model, apiKey })
      await new Promise((r) => setTimeout(r, 1200));
      onConnected();
      onClose();
      setApiKey("");
    } catch (err: any) {
      setError(err?.message ?? "Failed to connect. Check your key and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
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
              Enter your API key to sync conversations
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

        <Input
          label="API Key"
          type={showKey ? "text" : "password"}
          placeholder="sk-..."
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

        {/* Help accordion */}
        <button
          type="button"
          onClick={() => setShowHelp(!showHelp)}
          className="flex items-center gap-1.5 text-xs text-accent-blue hover:text-accent-blue/80 transition-colors"
        >
          {showHelp ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          How to find your API key
        </button>
        <AnimatePresence>
          {showHelp && (
            <motion.ol
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="list-decimal list-inside space-y-1.5 text-xs text-text-secondary overflow-hidden pl-1"
            >
              {HELP_GUIDES[model].map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </motion.ol>
          )}
        </AnimatePresence>
      </DialogBody>

      <DialogFooter>
        <Button variant="ghost" onClick={onClose} size="sm">
          Cancel
        </Button>
        <Button
          onClick={handleConnect}
          loading={loading}
          disabled={!apiKey.trim()}
          size="sm"
        >
          Connect
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
