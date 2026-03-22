"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ModelSelector } from "@/components/migrate/ModelSelector";
import { fetchMigrationDiff } from "@/lib/migrate/api";
import type { ConnectedModel } from "@/types/migrate";

interface LMEFProfile {
  id: string;
  name: string;
  createdAt: string;
  model: string;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token") || null;
}

async function fetchConnectedModels(): Promise<ConnectedModel[]> {
  const token = getToken();
  const res = await fetch("/api/models/connected", {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch connected models: ${res.status}`);
  }
  return res.json();
}

async function fetchUserProfiles(): Promise<LMEFProfile[]> {
  const token = getToken();
  const res = await fetch("/api/profiles", {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch profiles: ${res.status}`);
  }
  return res.json();
}

export default function SelectTargetPage() {
  const router = useRouter();

  const [models, setModels] = useState<ConnectedModel[]>([]);
  const [profiles, setProfiles] = useState<LMEFProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedTargetModelId, setSelectedTargetModelId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      setError(null);
      try {
        const [modelsData, profilesData] = await Promise.all([
          fetchConnectedModels(),
          fetchUserProfiles(),
        ]);
        setModels(modelsData);
        setProfiles(profilesData);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load data. Please try again."
        );
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const selectedProfile = profiles.find((p) => p.id === selectedProfileId) ?? null;
  const sourceModelId = selectedProfile?.model ?? null;

  const canConfirm =
    selectedProfileId !== null &&
    selectedTargetModelId !== null &&
    !isValidating;

  async function handleConfirm() {
    if (!selectedProfileId || !selectedTargetModelId) return;

    const targetModel = models.find((m) => m.id === selectedTargetModelId);
    if (!targetModel) return;

    setIsValidating(true);
    setError(null);

    try {
      // Pre-validate that diff is accessible before navigating
      await fetchMigrationDiff(selectedProfileId, targetModel.name);
      router.push(
        `/migrate/diff-view?sourceProfileId=${encodeURIComponent(selectedProfileId)}&targetModel=${encodeURIComponent(targetModel.name)}`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to validate migration path. Please try again."
      );
      setIsValidating(false);
    }
  }

  function handleProfileSelect(profileId: string) {
    setSelectedProfileId(profileId);
    // Reset target if it matches the new source model
    if (selectedTargetModelId) {
      const profile = profiles.find((p) => p.id === profileId);
      if (profile?.model === selectedTargetModelId) {
        setSelectedTargetModelId(null);
      }
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-sm">Loading migration options...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-100 rounded-lg flex items-center justify-center">
              <svg
                className="w-5 h-5 text-blue-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Migrate Profile</h1>
              <p className="text-sm text-gray-500">
                Select a source profile and target model to begin migration
              </p>
            </div>
          </div>

          {/* Step indicator */}
          <div className="mt-6 flex items-center gap-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center">
                <span className="text-xs font-medium text-white">1</span>
              </div>
              <span className="text-sm font-medium text-blue-600">Select Target</span>
            </div>
            <div className="flex-1 h-px bg-gray-200 mx-2" />
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center">
                <span className="text-xs font-medium text-gray-500">2</span>
              </div>
              <span className="text-sm font-medium text-gray-400">Review Diff</span>
            </div>
            <div className="flex-1 h-px bg-gray-200 mx-2" />
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center">
                <span className="text-xs font-medium text-gray-500">3</span>
              </div>
              <span className="text-sm font-medium text-gray-400">Migrate</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error banner */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-300 text-red-700 p-3 rounded flex items-start gap-2">
            <svg
              className="w-5 h-5 mt-0.5 flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="text-sm">{error}</p>
          </div>
        )}

        <div className="space-y-8">
          {/* Step 1: Select source profile */}
          <section>
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900">
                Step 1: Choose Source Profile
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Select the LMEF profile you want to migrate to another model.
              </p>
            </div>

            {profiles.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg
                    className="w-6 h-6 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                </div>
                <p className="text-gray-500 text-sm font-medium">No profiles found</p>
                <p className="text-gray-400 text-xs mt-1">
                  Complete the onboarding process to create your first LMEF profile.
                </p>
                <button
                  onClick={() => router.push("/onboarding")}
                  className="mt-4 inline-flex items-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Start Onboarding
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {profiles.map((profile) => {
                  const isSelected = selectedProfileId === profile.id;
                  return (
                    <button
                      key={profile.id}
                      onClick={() => handleProfileSelect(profile.id)}
                      className={`
                        text-left bg-white border rounded-xl p-4 transition-all duration-150
                        ${
                          isSelected
                            ? "border-blue-500 ring-2 ring-blue-500 ring-offset-1"
                            : "border-gray-200 hover:border-gray-300 hover:shadow-sm"
                        }
                      `}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`
                            w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0
                            ${isSelected ? "bg-blue-100" : "bg-gray-100"}
                          `}
                        >
                          <svg
                            className={`w-5 h-5 ${isSelected ? "text-blue-600" : "text-gray-500"}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                            />
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {profile.name}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5 truncate">
                            {profile.model}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {new Date(profile.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                        {isSelected && (
                          <div className="ml-auto flex-shrink-0">
                            <div className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center">
                              <svg
                                className="w-3 h-3 text-white"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={3}
                                  d="M5 13l4 4L19 7"
                                />
                              </svg>
                            </div>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Step 2: Select target model */}
          <section>
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900">
                Step 2: Choose Target Model
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Select the AI model you want to migrate your profile to.
                {sourceModelId && (
                  <span className="text-gray-400">
                    {" "}
                    (Source model is excluded from selection.)
                  </span>
                )}
              </p>
            </div>

            {models.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg
                    className="w-6 h-6 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    />
                  </svg>
                </div>
                <p className="text-gray-500 text-sm font-medium">No connected models</p>
                <p className="text-gray-400 text-xs mt-1">
                  Connect at least one AI model to enable migration.
                </p>
                <button
                  onClick={() => router.push("/settings/models")}
                  className="mt-4 inline-flex items-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Connect a Model
                </button>
              </div>
            ) : (
              <ModelSelector
                models={models}
                selectedModelId={selectedTargetModelId}
                onSelect={setSelectedTargetModelId}
                label="Target Model"
                excludeModelId={sourceModelId ?? undefined}
              />
            )}
          </section>

          {/* Selection summary */}
          {(selectedProfileId || selectedTargetModelId) && (
            <section className="bg-white border border-gray-200 rounded-xl p-4">
              <h3 className="text-sm font-medium text-gray-700 mb-3">
                Migration Summary
              </h3>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <p className="text-xs text-gray-500 mb-1">Source Profile</p>
                  {selectedProfile ? (
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded bg-blue-100 flex items-center justify-center">
                        <span className="text-xs font-medium text-blue-700">
                          {selectedProfile.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {selectedProfile.name}
                        </p>
                        <p className="text-xs text-gray-500">{selectedProfile.model}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">Not selected</p>
                  )}
                </div>

                <div className="flex-shrink-0">
                  <svg
                    className="w-5 h-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 8l4 4m0 0l-4 4m4-4H3"
                    />
                  </svg>
                </div>

                <div className="flex-1">
                  <p className="text-xs text-gray-500 mb-1">Target Model</p>
                  {selectedTargetModelId ? (
                    (() => {
                      const targetModel = models.find(
                        (m) => m.id === selectedTargetModelId
                      );
                      return targetModel ? (
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-purple-100 flex items-center justify-center">
                            <span className="text-xs font-medium text-purple-700">
                              {targetModel.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900">
                              {targetModel.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {targetModel.provider}
                            </p>
                          </div>
                        </div>
                      ) : null;
                    })()
                  ) : (
                    <p className="text-sm text-gray-400 italic">Not selected</p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => router.push("/")}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>

            <button
              onClick={handleConfirm}
              disabled={!canConfirm}
              className={`
                inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium rounded-lg transition-all duration-150
                ${
                  canConfirm
                    ? "bg-blue-600 text-white hover:bg-blue-700 shadow-sm hover:shadow"
                    : "bg-gray-100 text-gray-400 cursor-not-allowed"
                }
              `}
            >
              {isValidating ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Validating...
                </>
              ) : (
                <>
                  Review Differences
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </>
              )}
            </button>
          </div>

          {!canConfirm && !isValidating && (
            <p className="text-center text-xs text-gray-400 -mt-4">
              {!selectedProfileId && !selectedTargetModelId
                ? "Select a source profile and target model to continue"
                : !selectedProfileId
                ? "Select a source profile to continue"
                : "Select a target model to continue"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}