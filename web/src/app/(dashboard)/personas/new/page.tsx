"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { fadeInUp } from "@/lib/utils/animations";
import { PersonaForm } from "@/components/personas/PersonaForm";
import { useCreatePersona } from "@/lib/hooks/usePersonas";

export default function NewPersonaPage() {
  const router = useRouter();
  const createPersona = useCreatePersona();

  async function handleCreate(data: { name: string; description: string; emoji: string; accentColor: string }) {
    try {
      await createPersona.mutateAsync({
        name: data.name,
        description: data.description,
        avatar: data.emoji,
        accent_color: data.accentColor,
      });
      router.push("/personas");
    } catch {
      // Fallback for when API is unavailable
      router.push("/personas");
    }
  }

  return (
    <motion.div
      variants={fadeInUp}
      initial="hidden"
      animate="visible"
      className="max-w-md mx-auto"
    >
      <h1 className="text-2xl font-bold text-text-primary mb-1">Create Persona</h1>
      <p className="text-sm text-text-secondary mb-8">
        Build a new identity layer with its own encrypted context space.
      </p>

      <PersonaForm
        onSubmit={handleCreate}
        onCancel={() => router.back()}
        loading={createPersona.isPending}
      />
    </motion.div>
  );
}
