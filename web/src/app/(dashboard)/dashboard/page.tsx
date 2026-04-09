"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import {
  ArrowLeftRight,
  Search,
  Users,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useMyProfile } from "@/lib/hooks/useMyProfile";
import { useConnectedModels } from "@/lib/hooks/useModels";
import {
  staggerContainer,
  staggerItem,
  fadeInUp,
} from "@/lib/utils/animations";

import { IdentitySummaryCard } from "@/components/dashboard/IdentitySummaryCard";
import { PersonalityRadar } from "@/components/dashboard/PersonalityRadar";
import { ExplicitVsInferredCard } from "@/components/dashboard/ExplicitVsInferredCard";
import { KnowledgeMap } from "@/components/dashboard/KnowledgeMap";
import { CommunicationStyleCard } from "@/components/dashboard/CommunicationStyleCard";
import { EmotionalProfileCard } from "@/components/dashboard/EmotionalProfileCard";
import { DimensionCircles } from "@/components/dashboard/DimensionCircles";

/* ------------------------------------------------------------------ */
/*  Quick Actions config                                               */
/* ------------------------------------------------------------------ */

const QUICK_ACTIONS = [
  {
    title: "Migrate Context",
    subtitle: "Transfer your identity between AI models",
    href: "/migrate",
    icon: ArrowLeftRight,
    accentColor: "text-accent-blue",
    accentBg: "bg-accent-blue/10",
    accentBorder: "border-accent-blue/20",
  },
  {
    title: "Inspect Identity",
    subtitle: "Explore and audit your context elements",
    href: "/context",
    icon: Search,
    accentColor: "text-accent-cyan",
    accentBg: "bg-accent-cyan/10",
    accentBorder: "border-accent-cyan/20",
  },
  {
    title: "Switch Persona",
    subtitle: "Change your active identity layer",
    href: "#persona-switcher",
    icon: Users,
    accentColor: "text-accent-violet",
    accentBg: "bg-accent-violet/10",
    accentBorder: "border-accent-violet/20",
  },
  {
    title: "Export Identity",
    subtitle: "Download a portable copy of your data",
    href: "#export",
    icon: Download,
    accentColor: "text-dim-knowledge",
    accentBg: "bg-dim-knowledge/10",
    accentBorder: "border-dim-knowledge/20",
  },
];

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const { data: profileData } = useMyProfile();
  const { data: modelsData } = useConnectedModels();

  const totalElements = profileData?.totalElements ?? 0;
  const connectedCount = modelsData?.connections?.length ?? 0;
  const isEnriched = (profileData as any)?.isEnriched ?? false;

  // Extract enriched data
  const enriched = (profileData as any)?.enriched;
  const summary = (profileData as any)?.summary;
  const explicitFacts = (profileData as any)?.explicitFacts;
  const inferredTraits = (profileData as any)?.inferredTraits;

  // Extract name from profile
  const factual = profileData?.profile?.factual_profile as any;
  const name = factual?.name?.value ?? factual?.name ?? undefined;

  // Extract personality traits from enriched reasoning
  const personalityTraits = enriched?.reasoning_style?.personality_traits;

  // Extract knowledge domains
  const knowledgeDomains = enriched?.knowledge_graph?.domains;

  // Extract communication style
  const commProfile = enriched?.communication_profile;

  // Extract emotional data — unwrap AnnotatedValue format
  const rawEmot = enriched?.emotional_fingerprint;
  const emotSentiment = rawEmot?.baseline_sentiment
    ? { value: rawEmot.baseline_sentiment.value, explanation: rawEmot.baseline_sentiment.explanation }
    : undefined;
  const emotDrivers = Array.isArray(rawEmot?.motivation_drivers)
    ? rawEmot.motivation_drivers.map((d: any) => ({
        name: d?.value?.driver ?? d?.driver ?? '',
        salience: d?.value?.salience === 'high' ? 0.9 : d?.value?.salience === 'medium' ? 0.6 : 0.3,
        category: d?.value?.category ?? d?.category,
        explanation: d?.explanation,
      }))
    : undefined;
  const emotRange = rawEmot?.emotional_range?.value
    ? {
        dominant_emotions: (rawEmot.emotional_range.value.dominant_emotions ?? []).map((e: any) =>
          typeof e === 'string' ? e : e?.value ?? String(e)
        ),
      }
    : undefined;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-6xl mx-auto space-y-6"
    >
      {/* Identity Summary */}
      <motion.div variants={fadeInUp}>
        <IdentitySummaryCard
          summary={summary}
          name={name}
          totalElements={totalElements}
          modelsConnected={connectedCount}
        />
      </motion.div>

      {/* Dimension Circles */}
      <motion.div variants={staggerItem}>
        <DimensionCircles counts={profileData?.counts ?? { factual: 0, reasoning: 0, communication: 0, knowledge: 0, emotional: 0 }} />
      </motion.div>

      {/* Personality Radar + Explicit vs Inferred */}
      <motion.div variants={staggerItem} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PersonalityRadar traits={personalityTraits} />
        <ExplicitVsInferredCard
          explicitFacts={explicitFacts}
          inferredTraits={inferredTraits}
        />
      </motion.div>

      {/* Knowledge Map */}
      <motion.div variants={staggerItem}>
        <KnowledgeMap domains={knowledgeDomains} />
      </motion.div>

      {/* Communication + Emotional */}
      <motion.div variants={staggerItem} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CommunicationStyleCard
          formality={commProfile?.formality_level}
          verbosity={commProfile?.verbosity}
          directness={commProfile?.directness_score}
          preferredFormats={
            Array.isArray(commProfile?.preferred_formats)
              ? commProfile.preferred_formats
              : commProfile?.preferred_formats?.value ?? undefined
          }
          behavioralInsights={commProfile?.behavioral_insights}
        />
        <EmotionalProfileCard
          sentiment={emotSentiment}
          motivationDrivers={emotDrivers}
          emotionalRange={emotRange}
        />
      </motion.div>


      {/* Connected Models Strip */}
      <motion.section variants={staggerItem}>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">
          Connected Models
        </h2>
        {connectedCount > 0 ? (
          <div className="flex flex-wrap gap-2">
            {modelsData!.connections.map((conn) => (
              <Link
                key={conn.id}
                href="/models"
                className="glass glass-hover rounded-full px-4 py-2 flex items-center gap-2 text-sm border border-glass-border hover:border-white/[0.12]"
              >
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                <span className="text-text-primary font-medium capitalize">{conn.model}</span>
                <span className="text-text-muted text-xs">
                  {conn.elements_synced > 0
                    ? `${conn.elements_synced} elements`
                    : "Connected"}
                </span>
              </Link>
            ))}
            <Link
              href="/models"
              className="glass glass-hover rounded-full px-4 py-2 flex items-center gap-2 text-sm border border-dashed border-white/10 hover:border-white/20 text-text-muted"
            >
              + Connect Model
            </Link>
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            No models connected yet.{" "}
            <Link href="/models" className="text-accent-blue hover:underline">
              Connect a model
            </Link>
          </p>
        )}
      </motion.section>

      {/* Quick Actions */}
      <motion.section variants={staggerItem}>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            const cardClassName = cn(
              "glass glass-hover flex items-center gap-4 rounded-xl p-5 w-full h-full text-left transition-transform cursor-pointer",
              "border border-glass-border hover:border-white/[0.12]",
            );

            const inner = (
              <>
                <span
                  className={cn(
                    "shrink-0 w-12 h-12 rounded-xl flex items-center justify-center",
                    action.accentBg,
                    "border",
                    action.accentBorder,
                  )}
                >
                  <Icon className={cn("w-6 h-6", action.accentColor)} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary">
                    {action.title}
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                    {action.subtitle}
                  </p>
                </div>
              </>
            );

            return (
              <motion.div
                key={action.title}
                variants={staggerItem}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.2 }}
              >
                {action.href.startsWith("#") ? (
                  <button className={cardClassName}>{inner}</button>
                ) : (
                  <Link href={action.href} className={cardClassName}>
                    {inner}
                  </Link>
                )}
              </motion.div>
            );
          })}
        </div>
      </motion.section>
    </motion.div>
  );
}
