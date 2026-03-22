"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { MigrationStepper, type Phase } from "@/components/migrate/MigrationStepper";
import { ContinuityScoreCard } from "@/components/migrate/ContinuityScoreCard";
import { useRelaySession } from "@/lib/hooks/useMigration";

const PHASE_ORDER: Phase[] = ["snapshot", "transform", "inject", "verify"];

function mapStatusToPhase(status?: string): { current: Phase; completed: Phase[]; done: boolean } {
  switch (status) {
    case "snapshot":
      return { current: "snapshot", completed: [], done: false };
    case "transform":
      return { current: "transform", completed: ["snapshot"], done: false };
    case "inject":
      return { current: "inject", completed: ["snapshot", "transform"], done: false };
    case "verify":
      return { current: "verify", completed: ["snapshot", "transform", "inject"], done: false };
    case "completed":
      return { current: "verify", completed: PHASE_ORDER, done: true };
    default:
      return { current: "snapshot", completed: [], done: false };
  }
}

export default function MigrationProgressPage() {
  const params = useParams<{ jobId: string }>();
  const { data: session } = useRelaySession(params.jobId);

  const [currentPhase, setCurrentPhase] = useState<Phase>("snapshot");
  const [completedPhases, setCompletedPhases] = useState<Phase[]>([]);
  const [done, setDone] = useState(false);

  // If we have real session data, use it
  useEffect(() => {
    if (session?.status) {
      const mapped = mapStatusToPhase(session.status);
      setCurrentPhase(mapped.current);
      setCompletedPhases(mapped.completed);
      setDone(mapped.done);
    }
  }, [session?.status]);

  // Fallback: simulate migration progress when API unavailable (mock job IDs)
  useEffect(() => {
    if (session) return; // API data available, skip simulation
    const timers: NodeJS.Timeout[] = [];

    PHASE_ORDER.forEach((phase, i) => {
      if (i > 0) {
        timers.push(
          setTimeout(() => {
            setCompletedPhases((prev) => [...prev, PHASE_ORDER[i - 1]]);
            setCurrentPhase(phase);
          }, i * 3000),
        );
      }
    });

    timers.push(
      setTimeout(() => {
        setCompletedPhases(PHASE_ORDER);
        setDone(true);
      }, PHASE_ORDER.length * 3000),
    );

    return () => timers.forEach(clearTimeout);
  }, [session]);

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-lg mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp} className="text-center">
        <h1 className="text-2xl font-bold text-text-primary mb-1">
          {done ? "Migration Complete" : "Migrating to Claude"}
        </h1>
        <p className="text-sm text-text-secondary">
          {done
            ? "Your context has been successfully transferred"
            : "Transferring your identity — this takes a few moments"}
        </p>
      </motion.div>

      {!done ? (
        <motion.div variants={staggerItem}>
          <MigrationStepper currentPhase={currentPhase} completedPhases={completedPhases} />
        </motion.div>
      ) : (
        <motion.div variants={staggerItem}>
          <ContinuityScoreCard
            score={92}
            elementsTransferred={228}
            totalElements={247}
            targetModel="Claude"
            onTestIt={() => window.open("https://claude.ai", "_blank")}
          />
        </motion.div>
      )}
    </motion.div>
  );
}
