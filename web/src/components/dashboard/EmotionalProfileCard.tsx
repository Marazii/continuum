"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";

interface MotivationDriver {
  name: string;
  salience: number; // 0-1
  category?: string;
  explanation?: string;
}

interface EmotionalProfileCardProps {
  sentiment?: { value: string | number; explanation?: string };
  motivationDrivers?: MotivationDriver[];
  emotionalRange?: { dominant_emotions?: Array<{ value: string; explanation?: string }> | string[] };
}

/* Map sentiment string to a 0-1 scale: 0 = negative, 0.5 = neutral, 1 = positive */
const SENTIMENT_MAP: Record<string, number> = {
  "very negative": 0.05,
  negative: 0.2,
  "somewhat negative": 0.35,
  neutral: 0.5,
  "somewhat positive": 0.65,
  positive: 0.8,
  "very positive": 0.95,
};

function resolveSentiment(val: string | number | undefined): number {
  if (val === undefined || val === null) return 0.5;
  if (typeof val === "number") return Math.max(0, Math.min(1, val));
  return SENTIMENT_MAP[String(val).toLowerCase().trim()] ?? 0.5;
}

const CATEGORY_COLORS: Record<string, string> = {
  achievement: "#3B82F6",
  social: "#8B5CF6",
  autonomy: "#06B6D4",
  security: "#F59E0B",
  growth: "#10B981",
  default: "#3B82F6",
};

/* Semi-circular arc gauge */
function SentimentArc({ value, explanation }: { value: number; explanation?: string }) {
  const cx = 120;
  const cy = 110;
  const r = 80;
  // Arc from PI (left) to 0 (right)
  const startAngle = Math.PI;
  const endAngle = 0;
  const needleAngle = startAngle - value * (startAngle - endAngle);
  const needleX = cx + r * 0.85 * Math.cos(needleAngle);
  const needleY = cy - r * 0.85 * Math.sin(needleAngle);

  // Arc path for the track
  const arcPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  // Gradient stops for the arc
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 240 130" className="w-full max-w-[260px]">
        <defs>
          <linearGradient id="sentimentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F43F5E" />
            <stop offset="50%" stopColor="#5A6478" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        {/* Track */}
        <path d={arcPath} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="10" strokeLinecap="round" />

        {/* Colored arc */}
        <path d={arcPath} fill="none" stroke="url(#sentimentGrad)" strokeWidth="10" strokeLinecap="round" />

        {/* Needle */}
        <motion.circle
          cx={needleX}
          cy={needleY}
          r="6"
          fill="white"
          stroke="#0B0F1A"
          strokeWidth="3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.3 }}
          style={{ filter: "drop-shadow(0 0 4px rgba(255,255,255,0.3))" }}
        />

        {/* Labels */}
        <text x="25" y="125" className="fill-text-muted text-[10px]">Negative</text>
        <text x="100" y="20" className="fill-text-muted text-[10px]" textAnchor="middle">Neutral</text>
        <text x="195" y="125" className="fill-text-muted text-[10px]">Positive</text>
      </svg>
      {explanation && (
        <p className="text-[11px] text-text-secondary text-center mt-1 max-w-[240px]">
          {explanation}
        </p>
      )}
    </div>
  );
}

export function EmotionalProfileCard({
  sentiment,
  motivationDrivers,
  emotionalRange,
}: EmotionalProfileCardProps) {
  const hasData = sentiment || (motivationDrivers && motivationDrivers.length > 0) || emotionalRange;

  return (
    <Card padding="lg">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        <h3 className="text-base font-semibold text-text-primary mb-5">Emotional Profile</h3>

        {!hasData ? (
          <p className="text-sm text-text-muted italic text-center py-8">
            Enrich your profile to see emotional insights
          </p>
        ) : (
          <div className="space-y-6">
            {/* Sentiment arc */}
            {sentiment && (
              <SentimentArc
                value={resolveSentiment(sentiment.value)}
                explanation={sentiment.explanation}
              />
            )}

            {/* Motivation drivers */}
            {motivationDrivers && motivationDrivers.length > 0 && (
              <div>
                <p className="text-xs text-text-muted mb-3">Motivation Drivers</p>
                <div className="space-y-2">
                  {[...motivationDrivers]
                    .sort((a, b) => (b.salience ?? 0) - (a.salience ?? 0))
                    .map((driver, i) => {
                      const color =
                        CATEGORY_COLORS[(driver.category ?? "default").toLowerCase()] ??
                        CATEGORY_COLORS.default;

                      return (
                        <div key={`driver-${i}`} className="flex items-center gap-3" title={driver.explanation || ''}>
                          <span className="text-xs text-text-secondary w-28 shrink-0 truncate">
                            {driver.name}
                          </span>
                          <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <motion.div
                              className="h-full rounded-full"
                              style={{ backgroundColor: color }}
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.round((driver.salience ?? 0) * 100)}%` }}
                              transition={{ delay: 0.1 + i * 0.05, duration: 0.6 }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Dominant emotions */}
            {emotionalRange?.dominant_emotions && emotionalRange.dominant_emotions.length > 0 && (
              <div>
                <p className="text-xs text-text-muted mb-2">Dominant Emotions</p>
                <div className="flex flex-wrap gap-1.5">
                  {emotionalRange.dominant_emotions.map((emotion, i) => {
                    const label = typeof emotion === "string" ? emotion : (emotion as any)?.value ?? String(emotion);
                    const colors = [
                      "bg-accent-blue/15 text-accent-blue",
                      "bg-accent-violet/15 text-accent-violet",
                      "bg-accent-cyan/15 text-accent-cyan",
                      "bg-dim-knowledge/15 text-dim-knowledge",
                      "bg-dim-emotional/15 text-dim-emotional",
                    ];
                    return (
                      <span
                        key={`emotion-${i}`}
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${colors[i % colors.length]}`}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </Card>
  );
}
