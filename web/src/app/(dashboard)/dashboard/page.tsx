"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import {
  Brain,
  Plug,
  User,
  ArrowLeftRight,
  Search,
  Users,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { usePersonas } from "@/lib/hooks/usePersonas";
import { useRelaySessions } from "@/lib/hooks/useMigration";
import { useMyProfile } from "@/lib/hooks/useMyProfile";
import { useConnectedModels } from "@/lib/hooks/useModels";
import {
  staggerContainer,
  staggerItem,
  fadeInUp,
} from "@/lib/utils/animations";

/* ------------------------------------------------------------------ */
/*  Static UI config                                                   */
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
/*  Identity Orb (CSS placeholder)                                     */
/* ------------------------------------------------------------------ */

const LMEF_RINGS = [
  { size: 100, color: "59,130,246", label: "Factual", baseOpacity: 0.35 },
  { size: 82, color: "139,92,246", label: "Reasoning", baseOpacity: 0.3 },
  { size: 64, color: "6,182,212", label: "Communication", baseOpacity: 0.25 },
  { size: 46, color: "245,158,11", label: "Knowledge", baseOpacity: 0.2 },
  { size: 28, color: "244,63,94", label: "Emotional", baseOpacity: 0.25 },
];

function IdentityOrb() {
  return (
    <div className="relative w-52 h-52 mx-auto mb-10 group/orb">
      {/* Slow rotation wrapper */}
      <div className="absolute inset-0 animate-spin-slow">
        {LMEF_RINGS.map((ring, i) => (
          <motion.span
            key={i}
            className="absolute rounded-full left-1/2 top-1/2 cursor-pointer"
            style={{
              width: `${ring.size}%`,
              height: `${ring.size}%`,
              x: "-50%",
              y: "-50%",
              background: `radial-gradient(circle, transparent 50%, rgba(${ring.color},${ring.baseOpacity}) 100%)`,
              border: `1px solid rgba(${ring.color},${ring.baseOpacity})`,
            }}
            whileHover={{
              scale: 1.08,
              background: `radial-gradient(circle, transparent 30%, rgba(${ring.color},${ring.baseOpacity * 2.2}) 100%)`,
              border: `2px solid rgba(${ring.color},${ring.baseOpacity * 2.5})`,
              boxShadow: `0 0 24px 4px rgba(${ring.color},0.25), inset 0 0 16px rgba(${ring.color},0.12)`,
              transition: { duration: 0.3, ease: "easeOut" },
            }}
          />
        ))}
      </div>

      {/* Hover labels — positioned outside the spinning wrapper so they don't rotate */}
      {LMEF_RINGS.map((ring, i) => {
        // Position labels at the right edge of each ring
        const offset = (ring.size / 100) * 104; // px from center (orb is 208px)
        return (
          <motion.div
            key={`label-${i}`}
            className="absolute left-1/2 top-1/2 pointer-events-none z-10"
            style={{
              x: "-50%",
              y: "-50%",
            }}
          >
            <motion.span
              className="absolute whitespace-nowrap text-[10px] font-medium rounded-full px-2 py-0.5"
              style={{
                left: `${offset}px`,
                top: "-8px",
                color: `rgba(${ring.color},0.9)`,
                backgroundColor: `rgba(${ring.color},0.08)`,
                border: `1px solid rgba(${ring.color},0.15)`,
                opacity: 0,
              }}
              initial={false}
            >
              {ring.label}
            </motion.span>
          </motion.div>
        );
      })}

      {/* Center glow */}
      <motion.span
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full glow-border-active"
        style={{
          background:
            "radial-gradient(circle, rgba(139,92,246,0.6) 0%, rgba(59,130,246,0.3) 60%, transparent 100%)",
        }}
        whileHover={{
          scale: 1.4,
          boxShadow: "0 0 32px 8px rgba(139,92,246,0.4)",
        }}
        transition={{ duration: 0.3 }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const { data: personas } = usePersonas();
  const { data: relayData } = useRelaySessions();
  const { data: profileData } = useMyProfile();
  const { data: modelsData } = useConnectedModels();

  const activePersona = personas?.find((p: { is_active: boolean }) => p.is_active);
  const recentMigrations = relayData?.sessions?.length ?? 0;
  const totalElements = profileData?.totalElements ?? 0;
  const connectedCount = modelsData?.connections?.length ?? 0;

  const quickStats = [
    {
      label: "Context Elements",
      value: totalElements > 0 ? String(totalElements) : "–",
      icon: Brain,
      color: "text-accent-blue",
    },
    {
      label: "Models Connected",
      value: String(connectedCount),
      icon: Plug,
      color: "text-success",
    },
    {
      label: "Migrations",
      value: String(recentMigrations),
      icon: ArrowLeftRight,
      color: "text-accent-cyan",
    },
    {
      label: "Active Persona",
      value: activePersona?.name ?? "–",
      icon: User,
      color: "text-accent-violet",
    },
  ];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-6xl mx-auto space-y-10"
    >
      {/* Header + Orb */}
      <motion.section variants={fadeInUp} className="text-center pt-4">
        <h1 className="text-3xl md:text-4xl font-bold text-text-primary mb-2">
          Your Digital Self
        </h1>
        <p className="text-text-secondary text-sm md:text-base max-w-md mx-auto mb-8">
          Your unified AI identity — synced, private, and portable.
        </p>
        <IdentityOrb />
        {profileData?.profile && (
          <div className="flex flex-wrap justify-center gap-4 mt-2">
            {LMEF_RINGS.map((ring) => {
              const dimKey = ring.label.toLowerCase() as "factual" | "reasoning" | "communication" | "knowledge" | "emotional";
              const count = profileData.counts?.[dimKey] ?? 0;
              return (
                <Link
                  key={ring.label}
                  href="/context"
                  className="text-center group cursor-pointer"
                >
                  <p
                    className="text-lg font-bold transition-colors"
                    style={{ color: `rgba(${ring.color},0.9)` }}
                  >
                    {count}
                  </p>
                  <p className="text-[10px] text-text-muted group-hover:text-text-secondary transition-colors">
                    {ring.label}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </motion.section>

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
              Connect a model →
            </Link>
          </p>
        )}
      </motion.section>

      {/* Quick Stats */}
      <motion.section variants={staggerItem}>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">
          Overview
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {quickStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={stat.label}
                variants={staggerItem}
                className="glass rounded-xl p-4"
              >
                <Icon
                  className={cn("w-5 h-5 mb-2.5", stat.color)}
                />
                <p className="text-2xl font-bold text-text-primary">
                  {stat.value}
                </p>
                <p className="text-xs text-text-secondary mt-0.5">
                  {stat.label}
                </p>
              </motion.div>
            );
          })}
        </div>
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
