"use client";

import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { PersonaCard, type Persona } from "@/components/personas/PersonaCard";
import { usePersonas } from "@/lib/hooks/usePersonas";
import { SkeletonCard } from "@/components/ui/Skeleton";

function mapApiPersona(p: { id: string; name: string; description?: string; avatar?: string; accent_color?: string; is_active: boolean }): Persona {
  return {
    id: p.id,
    name: p.name,
    description: p.description ?? "",
    emoji: p.avatar ?? "🎭",
    accentColor: p.accent_color ?? "#3B82F6",
    isActive: p.is_active,
    dimensions: { factual: 0, reasoning: 0, communication: 0, knowledge: 0, emotional: 0 },
    connectedModels: [],
  };
}

export default function PersonasPage() {
  const router = useRouter();
  const { data: apiPersonas, isLoading } = usePersonas();

  const personaList: any[] = Array.isArray(apiPersonas) ? apiPersonas : (apiPersonas as any)?.personas ?? [];
  const personas = personaList.map(mapApiPersona);

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-4xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">PersonaVault</h1>
        <p className="text-sm text-text-secondary">
          Be anyone. Bleed nothing. Each persona is cryptographically isolated.
        </p>
      </motion.div>

      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} className="min-h-[200px]" />)}
        </div>
      )}

      {!isLoading && (
      <motion.div
        variants={staggerContainer}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {personas.map((persona) => (
          <motion.div key={persona.id} variants={staggerItem}>
            <PersonaCard
              persona={persona}
              onClick={() => router.push(`/personas/${persona.id}`)}
            />
          </motion.div>
        ))}

        {/* Create new persona card */}
        <motion.div
          variants={staggerItem}
          whileHover={{ y: -3 }}
          transition={{ duration: 0.2 }}
          onClick={() => router.push("/personas/new")}
          className="rounded-xl border-2 border-dashed border-white/[0.08] p-5 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-white/[0.15] hover:bg-white/[0.02] transition-all min-h-[200px]"
        >
          <span className="w-12 h-12 rounded-xl bg-white/[0.04] flex items-center justify-center">
            <Plus className="w-6 h-6 text-text-muted" />
          </span>
          <div className="text-center">
            <p className="text-sm font-medium text-text-secondary">Create Persona</p>
            <p className="text-xs text-text-muted mt-0.5">Add a new identity layer</p>
          </div>
        </motion.div>
      </motion.div>
      )}
    </motion.div>
  );
}
