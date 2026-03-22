"use client";

import React from "react";
import type { ConnectedModel } from "@/types/migrate";

interface ModelSelectorProps {
  models: ConnectedModel[];
  selectedModelId: string | null;
  onSelect: (modelId: string) => void;
  label: string;
  excludeModelId?: string;
}

function getProviderColor(provider: string): string {
  const colorMap: Record<string, string> = {
    anthropic: "bg-orange-500",
    openai: "bg-green-600",
    google: "bg-blue-500",
    meta: "bg-blue-700",
    mistral: "bg-purple-600",
    cohere: "bg-teal-600",
    amazon: "bg-yellow-600",
    microsoft: "bg-blue-600",
  };
  const key = provider.toLowerCase();
  return colorMap[key] ?? "bg-gray-500";
}

function getProviderInitial(name: string): string {
  return name.charAt(0).toUpperCase();
}

function ConnectionStatusBadge({ isConnected }: { isConnected: boolean }) {
  if (isConnected) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700 border border-green-200">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
        Connected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 border border-gray-200">
      <span className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block" />
      Not connected
    </span>
  );
}

export function ModelSelector({
  models,
  selectedModelId,
  onSelect,
  label,
  excludeModelId,
}: ModelSelectorProps): JSX.Element {
  const filteredModels = models.filter((m) => m.id !== excludeModelId);

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-semibold text-gray-700 mb-3">
          {label}
        </label>
      )}

      {filteredModels.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 text-center">
          <svg
            className="w-10 h-10 text-gray-300 mb-3"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-sm text-gray-500 font-medium">No models available</p>
          <p className="text-xs text-gray-400 mt-1">
            Connect a model to get started
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {filteredModels.map((model) => {
            const isSelected = selectedModelId === model.id;
            const isDisabled = !model.isConnected;

            const baseClasses =
              "relative flex flex-col items-start gap-3 rounded-xl border-2 p-4 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2";

            let stateClasses: string;
            if (isDisabled) {
              stateClasses =
                "border-gray-200 bg-gray-50 cursor-not-allowed opacity-60";
            } else if (isSelected) {
              stateClasses =
                "border-blue-500 bg-blue-50 ring-2 ring-blue-500 ring-offset-1 cursor-pointer shadow-sm";
            } else {
              stateClasses =
                "border-gray-200 bg-white hover:border-blue-300 hover:bg-blue-50/40 hover:shadow-sm cursor-pointer";
            }

            return (
              <button
                key={model.id}
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  if (!isDisabled) {
                    onSelect(model.id);
                  }
                }}
                aria-pressed={isSelected}
                aria-disabled={isDisabled}
                className={`${baseClasses} ${stateClasses}`}
              >
                {/* Selected indicator */}
                {isSelected && (
                  <span className="absolute top-2.5 right-2.5 flex items-center justify-center w-5 h-5 rounded-full bg-blue-500">
                    <svg
                      className="w-3 h-3 text-white"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={3}
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </span>
                )}

                {/* Model logo placeholder */}
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-lg select-none flex-shrink-0 ${getProviderColor(
                    model.provider
                  )} ${isDisabled ? "grayscale" : ""}`}
                  aria-hidden="true"
                >
                  {getProviderInitial(model.name)}
                </div>

                {/* Model info */}
                <div className="w-full min-w-0">
                  <p
                    className={`text-sm font-semibold truncate leading-tight ${
                      isDisabled ? "text-gray-400" : "text-gray-800"
                    }`}
                  >
                    {model.name}
                  </p>
                  <p
                    className={`text-xs truncate mt-0.5 ${
                      isDisabled ? "text-gray-300" : "text-gray-500"
                    }`}
                  >
                    {model.provider}
                  </p>
                  <div className="mt-2">
                    <ConnectionStatusBadge isConnected={model.isConnected} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ModelSelector;