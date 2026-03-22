"use client";

import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Trash2 } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { PersonaForm } from "@/components/personas/PersonaForm";
import { IsolationBanner } from "@/components/personas/IsolationBanner";
import { Button } from "@/components/ui/Button";
import { usePersona, useUpdatePersona, useDeletePersona } from "@/lib/hooks/usePersonas";
import { Skeleton } from "@/components/ui/Skeleton";

// Fallback mock when API is unavailable
const MOCK_PERSONA = {
  id: "1",
  name: "Work",
  description: "Professional identity for workplace AI interactions",
  emoji: "💼",
  accentColor: "#3B82F6",
  keyId: "kms-key-a4f2...c891",
  namespace: "ns-7b3e...d2f0",
  connectedModels: ["ChatGPT", "Claude"],
};

export default function PersonaDetailPage() {
  const params = useParams<{ personaId: string }>();
  const router = useRouter();
  const { data: apiPersona, isLoading } = usePersona(params.personaId);
  const updatePersona = useUpdatePersona();
  const deletePersona = useDeletePersona();

  const persona = apiPersona
    ? {
        id: apiPersona.id,
        name: apiPersona.name,
        description: apiPersona.description ?? "",
        emoji: apiPersona.avatar ?? "💼",
        accentColor: apiPersona.accent_color ?? "#3B82F6",
        keyId: "kms-key-a4f2...c891",
        namespace: "ns-7b3e...d2f0",
        connectedModels: ["ChatGPT", "Claude"],
      }
    : MOCK_PERSONA;

  async function handleSave(data: { name: string; description: string; emoji: string; accentColor: string }) {
    try {
      await updatePersona.mutateAsync({
        id: params.personaId,
        name: data.name,
        description: data.description,
        avatar: data.emoji,
        accent_color: data.accentColor,
      });
      router.push("/personas");
    } catch {
      router.push("/personas");
    }
  }

  async function handleDelete() {
    try {
      await deletePersona.mutateAsync(params.personaId);
    } catch {
      // noop
    }
    router.push("/personas");
  }

  if (isLoading) {
    return (
      <div className="max-w-md mx-auto space-y-6">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-md mx-auto space-y-6"
    >
      {/* Back link */}
      <motion.div variants={fadeInUp}>
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-text-muted hover:text-text-secondary transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Personas
        </button>
        <h1 className="text-2xl font-bold text-text-primary mb-1">Edit Persona</h1>
      </motion.div>

      {/* Isolation banner */}
      <motion.div variants={staggerItem}>
        <IsolationBanner keyId={persona.keyId} namespace={persona.namespace} />
      </motion.div>

      {/* Connected models */}
      <motion.div variants={staggerItem} className="glass rounded-xl p-4">
        <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
          Connected Models
        </h3>
        <div className="flex gap-2">
          {persona.connectedModels.map((model) => (
            <span
              key={model}
              className="text-xs font-medium text-text-secondary bg-white/[0.04] rounded-full px-3 py-1"
            >
              {model}
            </span>
          ))}
        </div>
      </motion.div>

      {/* Form */}
      <motion.div variants={staggerItem}>
        <PersonaForm
          onSubmit={handleSave}
          onCancel={() => router.back()}
          initialData={{
            name: persona.name,
            description: persona.description,
            emoji: persona.emoji,
            accentColor: persona.accentColor,
          }}
          loading={updatePersona.isPending}
        />
      </motion.div>

      {/* Danger zone */}
      <motion.div variants={staggerItem} className="pt-4 border-t border-white/[0.06]">
        <Button
          variant="danger"
          size="sm"
          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
          loading={deletePersona.isPending}
          onClick={handleDelete}
        >
          Delete Persona
        </Button>
      </motion.div>
    </motion.div>
  );
}
