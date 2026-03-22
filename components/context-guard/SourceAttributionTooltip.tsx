'use client';

import React, { useState } from 'react';
import type { SourceAttribution } from '../../lib/context-guard/types';

interface SourceAttributionTooltipProps {
  source: SourceAttribution;
}

function formatDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return isoString;
  }
}

function capitalizeModel(model: string): string {
  if (!model) return model;
  return model.charAt(0).toUpperCase() + model.slice(1);
}

export function SourceAttributionTooltip({
  source,
}: SourceAttributionTooltipProps): JSX.Element {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div
      className="relative inline-block"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
    >
      {/* Trigger: model name */}
      <span
        className="cursor-default underline decoration-dotted decoration-gray-400 text-gray-700 text-sm font-medium"
        tabIndex={0}
        aria-describedby="source-attribution-tooltip"
      >
        {capitalizeModel(source.model)}
      </span>

      {/* Tooltip */}
      {isVisible && (
        <div
          id="source-attribution-tooltip"
          role="tooltip"
          className="
            absolute
            bottom-full
            left-1/2
            -translate-x-1/2
            mb-2
            z-50
            w-72
            bg-gray-900
            text-white
            text-xs
            rounded-lg
            shadow-xl
            px-4
            py-3
            pointer-events-none
          "
        >
          {/* Arrow */}
          <div
            className="
              absolute
              top-full
              left-1/2
              -translate-x-1/2
              w-0
              h-0
              border-l-4
              border-r-4
              border-t-4
              border-l-transparent
              border-r-transparent
              border-t-gray-900
            "
            aria-hidden="true"
          />

          <div className="space-y-1.5">
            <div className="flex items-start gap-2">
              <span className="text-gray-400 flex-shrink-0 w-28">Model:</span>
              <span className="text-white font-medium break-all">
                {capitalizeModel(source.model)}
              </span>
            </div>

            <div className="flex items-start gap-2">
              <span className="text-gray-400 flex-shrink-0 w-28">
                Conversation ID:
              </span>
              <span
                className="text-white font-mono break-all"
                style={{ wordBreak: 'break-all' }}
              >
                {source.conversationId}
              </span>
            </div>

            <div className="flex items-start gap-2">
              <span className="text-gray-400 flex-shrink-0 w-28">Date:</span>
              <span className="text-white">{formatDate(source.date)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}