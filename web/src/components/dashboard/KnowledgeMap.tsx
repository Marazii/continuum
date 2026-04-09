"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card } from "@/components/ui/Card";

interface Domain {
  name: string;
  category: string;
  proficiency: string;
  confidence: number;
  explanation: string;
  evidence: string[];
}

interface KnowledgeMapProps {
  domains?: Domain[];
}

const PROFICIENCY_WIDTH: Record<string, number> = {
  beginner: 20,
  intermediate: 40,
  advanced: 60,
  expert: 80,
};

function groupByCategory(domains: Domain[]): Record<string, Domain[]> {
  const groups: Record<string, Domain[]> = {};
  for (const d of domains) {
    const cat = d.category || "Other";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(d);
  }
  return groups;
}

export function KnowledgeMap({ domains }: KnowledgeMapProps) {
  const [expandedDomain, setExpandedDomain] = useState<string | null>(null);

  if (!domains || domains.length === 0) {
    return (
      <Card padding="lg">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h3 className="text-base font-semibold text-text-primary mb-4">Knowledge Map</h3>
          <p className="text-sm text-text-muted italic text-center py-8">
            Upload conversations to map your knowledge
          </p>
        </motion.div>
      </Card>
    );
  }

  const groups = groupByCategory(domains);

  return (
    <Card padding="lg">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <h3 className="text-base font-semibold text-text-primary mb-5">Knowledge Map</h3>

        <div className="space-y-6">
          {Object.entries(groups).map(([category, items]) => (
            <div key={category}>
              <h4 className="text-xs font-medium text-text-muted uppercase tracking-wider mb-3">
                {category}
              </h4>

              <div className="space-y-2">
                {items.map((domain, i) => {
                  const isOpen = expandedDomain === `${category}-${domain.name}`;
                  const widthPct = PROFICIENCY_WIDTH[domain.proficiency.toLowerCase()] ?? 40;

                  return (
                    <div key={domain.name}>
                      <button
                        onClick={() =>
                          setExpandedDomain(isOpen ? null : `${category}-${domain.name}`)
                        }
                        className="w-full text-left rounded-lg hover:bg-white/[0.03] px-3 py-2 transition-colors"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm text-text-primary">{domain.name}</span>
                          <span className="text-[11px] text-text-muted capitalize">
                            {domain.proficiency}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <motion.div
                            className="h-full rounded-full"
                            style={{
                              background: "linear-gradient(90deg, #3B82F6, #8B5CF6)",
                            }}
                            initial={{ width: 0 }}
                            animate={{ width: `${widthPct}%` }}
                            transition={{ delay: i * 0.05, duration: 0.6, ease: "easeOut" }}
                          />
                        </div>
                      </button>

                      <AnimatePresence>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="px-3 pb-3 pt-1 space-y-2">
                              {domain.explanation && (
                                <p className="text-xs text-text-secondary leading-relaxed">
                                  {domain.explanation}
                                </p>
                              )}
                              {domain.evidence && domain.evidence.length > 0 && (
                                <div>
                                  <p className="text-[11px] text-text-muted mb-1">Evidence:</p>
                                  <ul className="list-disc list-inside space-y-0.5">
                                    {domain.evidence.map((e, ei) => (
                                      <li key={ei} className="text-xs text-text-secondary">
                                        {e}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </Card>
  );
}
