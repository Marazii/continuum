"use client";

import { useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { OnboardWizard } from "@/components/onboard/OnboardWizard";
import { ModelConnector } from "@/components/onboard/ModelConnector";
import { ExtractionVisualizer } from "@/components/onboard/ExtractionVisualizer";
import type { AIModel } from "@/lib/types/models";

type Step = 1 | 2 | 3;

const stepVariants = {
  enter: { opacity: 0, x: 40 },
  center: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -40 },
};

export default function OnboardPage() {
  const [step, setStep] = useState<Step>(1);
  const [connectedModels, setConnectedModels] = useState<AIModel[]>([]);

  const handleSignupComplete = useCallback(() => setStep(2), []);

  const handleModelsComplete = useCallback(
    (models: AIModel[]) => {
      setConnectedModels(models);
      setStep(3);
    },
    [],
  );

  return (
    <div className="flex flex-col items-center min-h-screen">
      {/* Progress dots */}
      <div className="flex items-center gap-2 pt-8 pb-4">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`h-1.5 rounded-full transition-all duration-500 ${
              s === step
                ? "w-8 bg-gradient-to-r from-accent-blue to-accent-violet"
                : s < step
                  ? "w-4 bg-accent-blue/60"
                  : "w-4 bg-white/10"
            }`}
          />
        ))}
      </div>

      {/* Step content */}
      <div className="flex-1 w-full max-w-2xl px-6 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
              className="w-full"
            >
              <OnboardWizard onComplete={handleSignupComplete} />
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
              className="w-full"
            >
              <ModelConnector onComplete={handleModelsComplete} />
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
              className="w-full"
            >
              <ExtractionVisualizer connectedModels={connectedModels} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
