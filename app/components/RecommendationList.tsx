"use client";

import Link from "next/link";
import { Recommendation } from "../types/privacy";

interface RecommendationListProps {
  recommendations: Recommendation[];
}

const SEVERITY_ORDER: Record<Recommendation["severity"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const SEVERITY_BADGE_CLASSES: Record<Recommendation["severity"], string> = {
  high: "bg-red-100 text-red-800 border border-red-300",
  medium: "bg-amber-100 text-amber-800 border border-amber-300",
  low: "bg-blue-100 text-blue-800 border border-blue-300",
};

export default function RecommendationList({
  recommendations,
}: RecommendationListProps): JSX.Element {
  if (recommendations.length === 0) {
    return (
      <p className="text-green-600 font-medium py-4">
        No recommendations — your profile looks clean!
      </p>
    );
  }

  const sorted = [...recommendations].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );

  const resolveActionUrl = (rec: Recommendation): string | undefined => {
    if (rec.action_url) {
      return rec.action_url;
    }
    if (rec.context_element_id) {
      return `/contextguard?highlight=${encodeURIComponent(rec.context_element_id)}`;
    }
    return undefined;
  };

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-1">
        Recommendations
      </h3>
      {sorted.map((rec) => {
        const actionUrl = resolveActionUrl(rec);

        return (
          <div
            key={rec.id}
            className="flex items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
          >
            <span
              className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap mt-0.5 ${SEVERITY_BADGE_CLASSES[rec.severity]}`}
              aria-label={`Severity: ${rec.severity}`}
            >
              {rec.severity}
            </span>

            <p className="flex-1 text-sm text-gray-800 leading-relaxed">
              {rec.message}
            </p>

            {actionUrl && (
              <Link
                href={actionUrl}
                aria-label={`View element related to: ${rec.message}`}
                className="ml-2 inline-flex items-center whitespace-nowrap rounded border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-500"
              >
                View Element →
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}