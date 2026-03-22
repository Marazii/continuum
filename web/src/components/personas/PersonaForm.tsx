"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { fadeInUp } from "@/lib/utils/animations";

const EMOJI_OPTIONS = ["👤", "💼", "🎨", "🎮", "📚", "🔬", "🏠", "✈️", "🎵", "💡", "🌙", "🔥"];
const COLOR_OPTIONS = [
  "#3B82F6", "#8B5CF6", "#06B6D4", "#10B981", "#F59E0B",
  "#F43F5E", "#EC4899", "#6366F1", "#14B8A6", "#F97316",
];

interface Props {
  onSubmit: (data: { name: string; description: string; emoji: string; accentColor: string }) => void;
  onCancel: () => void;
  initialData?: { name: string; description: string; emoji: string; accentColor: string };
  loading?: boolean;
}

export function PersonaForm({ onSubmit, onCancel, initialData, loading }: Props) {
  const [name, setName] = useState(initialData?.name ?? "");
  const [description, setDescription] = useState(initialData?.description ?? "");
  const [emoji, setEmoji] = useState(initialData?.emoji ?? "👤");
  const [accentColor, setAccentColor] = useState(initialData?.accentColor ?? "#3B82F6");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), description: description.trim(), emoji, accentColor });
  }

  return (
    <motion.form
      variants={fadeInUp}
      initial="hidden"
      animate="visible"
      onSubmit={handleSubmit}
      className="space-y-6"
    >
      {/* Avatar preview */}
      <div className="flex justify-center">
        <span
          className="w-20 h-20 rounded-2xl flex items-center justify-center text-4xl transition-all duration-300"
          style={{
            background: `${accentColor}15`,
            border: `2px solid ${accentColor}40`,
            boxShadow: `0 0 20px ${accentColor}20`,
          }}
        >
          {emoji}
        </span>
      </div>

      {/* Emoji picker */}
      <div>
        <label className="text-sm font-medium text-text-secondary mb-2 block">Avatar</label>
        <div className="flex flex-wrap gap-2">
          {EMOJI_OPTIONS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              className={cn(
                "w-10 h-10 rounded-lg flex items-center justify-center text-xl transition-all",
                emoji === e
                  ? "bg-white/[0.08] border border-white/[0.15] scale-110"
                  : "bg-white/[0.02] border border-transparent hover:bg-white/[0.05]",
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      {/* Color picker */}
      <div>
        <label className="text-sm font-medium text-text-secondary mb-2 block">Accent Color</label>
        <div className="flex flex-wrap gap-2">
          {COLOR_OPTIONS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setAccentColor(c)}
              className={cn(
                "w-8 h-8 rounded-full transition-all",
                accentColor === c && "ring-2 ring-white/30 ring-offset-2 ring-offset-navy-950 scale-110",
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <Input
        label="Persona Name"
        placeholder="e.g., Work, Personal, Creative"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <Input
        label="Description"
        placeholder="A brief description of this identity"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="flex gap-3 pt-2">
        <Button variant="ghost" onClick={onCancel} type="button" className="flex-1">
          Cancel
        </Button>
        <Button type="submit" loading={loading} disabled={!name.trim()} className="flex-1">
          {initialData ? "Save Changes" : "Create Persona"}
        </Button>
      </div>
    </motion.form>
  );
}
