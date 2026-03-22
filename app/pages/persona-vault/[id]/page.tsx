app/pages/persona-vault/[id]/page.tsx
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { personaApi } from '@/lib/api/personas';
import { IsolationIndicator } from '@/components/persona-vault/IsolationIndicator';
import { PersonaLMEFPreview } from '@/components/persona-vault/PersonaLMEFPreview';
import { usePersonaStore } from '@/store/personaStore';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import Link from 'next/link';
import { ArrowLeftIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { useState } from 'react';

export default function PersonaDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = params?.id as string;

  const { activePersonaId, setActivePersona, setIsSwitching, isSwitching } = usePersonaStore();
  const isActive = activePersonaId === id;

  const [activateError, setActivateError] = useState<string | null>(null);

  const {
    data: persona,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['persona', id],
    queryFn: () => personaApi.getPersona(id),
    enabled: !!id,
    staleTime: 1000 * 60 * 2,
  });

  const activateMutation = useMutation({
    mutationFn: () => personaApi.activatePersona(id),
    onMutate: () => {
      setIsSwitching(true);
      setActivateError(null);
    },
    onSuccess: (data) => {
      if (persona) {
        setActivePersona({ ...persona, isActive: true });
      }
      queryClient.invalidateQueries({ queryKey: ['personas'] });
      queryClient.invalidateQueries({ queryKey: ['persona', id] });
      setIsSwitching(false);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof Error ? err.message : 'Failed to activate persona';
      setActivateError(message);
      setIsSwitching(false);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError || !persona) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-red-500 text-lg font-medium">
          {error instanceof Error ? error.message : 'Failed to load persona.'}
        </p>
        <Button variant="secondary" onClick={() => router.push('/persona-vault')}>
          Back to Vault
        </Button>
      </div>
    );
  }

  const initials = persona.name
    .split(' ')
    .map((part) => part[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('');

  const formattedCreatedAt = new Date(persona.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const formattedUpdatedAt = new Date(persona.updatedAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      {/* Header */}
      <div className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center gap-4">
          <Link
            href="/persona-vault"
            className="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            Back to Vault
          </Link>
          <span className="text-gray-300 dark:text-gray-700">/</span>
          <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate max-w-xs">
            {persona.name}
          </span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        {/* Persona Header Card */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
            {/* Avatar */}
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-2xl shadow-md flex-shrink-0"
              style={{ backgroundColor: persona.avatarColor }}
            >
              {initials}
            </div>

            {/* Name + Status */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-3 mb-1">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white truncate">
                  {persona.name}
                </h1>
                {isActive && (
                  <Badge color="green" size="sm">
                    Active
                  </Badge>
                )}
              </div>
              <div className="text-sm text-gray-500 dark:text-gray-400 space-y-0.5">
                <p>Created {formattedCreatedAt}</p>
                <p>Last updated {formattedUpdatedAt}</p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 flex-shrink-0">
              <Link href={`/persona-vault/${id}/settings`}>
                <Button variant="secondary" size="sm" className="flex items-center gap-1.5">
                  <PencilSquareIcon className="w-4 h-4" />
                  Settings
                </Button>
              </Link>
              <Button
                variant="primary"
                size="sm"
                disabled={isActive || isSwitching}
                onClick={() => activateMutation.mutate()}
                className="min-w-[100px]"
              >
                {isSwitching ? (
                  <span className="flex items-center gap-2">
                    <Spinner size="sm" />
                    Switching…
                  </span>
                ) : isActive ? (
                  'Active'
                ) : (
                  'Activate'
                )}
              </Button>
            </div>
          </div>

          {activateError && (
            <div className="mt-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-400">
              {activateError}
            </div>
          )}
        </div>

        {/* Two-column layout for Isolation + LMEF */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Cryptographic Isolation — Full Variant */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-6">
            <IsolationIndicator
              variant="full"
              status={persona.isolationProof.status}
              namespaceHash={persona.isolationProof.namespaceHash}
              algorithm={persona.isolationProof.algorithm}
              verifiedAt={persona.isolationProof.verifiedAt}
              personaId={id}
            />
          </div>

          {/* LMEF Preview */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-6">
            <PersonaLMEFPreview lmefSummary={persona.lmefProfile} />
          </div>
        </div>

        {/* Preferences Summary */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Preferences
            </h2>
            <Link href={`/persona-vault/${id}/settings`}>
              <Button variant="ghost" size="sm" className="text-blue-600 dark:text-blue-400">
                Edit Preferences
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Communication Style */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-1">
                Communication Style
              </p>
              <p className="text-sm text-gray-800 dark:text-gray-200 capitalize">
                {persona.preferences.communicationStyle}
              </p>
            </div>

            {/* Response Length */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-1">
                Response Length
              </p>
              <p className="text-sm text-gray-800 dark:text-gray-200 capitalize">
                {persona.preferences.responseLength}
              </p>
            </div>

            {/* Focus Domains */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">
                Focus Domains
              </p>
              {persona.preferences.focusDomains.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {persona.preferences.focusDomains.map((domain) => (
                    <Badge key={domain} color="blue" size="sm">
                      {domain}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400 dark:text-gray-500 italic">None set</p>
              )}
            </div>

            {/* Avoid Topics */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">
                Avoid Topics
              </p>
              {persona.preferences.avoidTopics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {persona.preferences.avoidTopics.map((topic) => (
                    <Badge key={topic} color="red" size="sm">
                      {topic}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400 dark:text-gray-500 italic">None set</p>
              )}
            </div>

            {/* Custom System Note */}
            {persona.preferences.customSystemNote && (
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-1">
                  Custom System Note
                </p>
                <p className="text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 rounded-lg px-4 py-3 font-mono whitespace-pre-wrap break-words">
                  {persona.preferences.customSystemNote}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Danger Zone */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-red-200 dark:border-red-900 shadow-sm p-6">
          <h2 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-2">
            Danger Zone
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
            Deleting this persona is permanent. All associated LMEF data, preferences, and isolation
            proofs will be removed.
          </p>
          <DeletePersonaButton
            personaId={id}
            personaName={persona.name}
            isActive={isActive}
            onDeleted={() => router.push('/persona-vault')}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Delete Persona Sub-component ────────────────────────────────────────────

interface DeletePersonaButtonProps {
  personaId: string;
  personaName: string;
  isActive: boolean;
  onDeleted: () => void;
}

function DeletePersonaButton({
  personaId,
  personaName,
  isActive,
  onDeleted,
}: DeletePersonaButtonProps) {
  const queryClient = useQueryClient();
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: () => personaApi.deletePersona(personaId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personas'] });
      onDeleted();
    },
    onError: (err: unknown) => {
      const message =
        err instanceof Error ? err.message : 'Failed to delete persona';
      setDeleteError(message);
    },
  });

  if (showConfirm) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-4 space-y-3">
        <p className="text-sm font-medium text-red-700 dark:text-red-300">
          Are you sure you want to delete{' '}
          <span className="font-bold">{personaName}</span>? This action cannot be undone.
        </p>
        {deleteError && (
          <p className="text-sm text-red-600 dark:text-red-400">{deleteError}</p>
        )}
        <div className="flex gap-3">
          <Button
            variant="danger"
            size="sm"
            disabled={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
            className="min-w-[100px]"
          >
            {deleteMutation.isPending ? (
              <span className="flex items-center gap-2">
                <Spinner size="sm" />
                Deleting…
              </span>
            ) : (
              'Yes, Delete'
            )}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={deleteMutation.isPending}
            onClick={() => {
              setShowConfirm(false);
              setDeleteError(null);
            }}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Button
      variant="danger"
      size="sm"
      disabled={isActive}
      onClick={() => setShowConfirm(true)}
      title={isActive ? 'Cannot delete the currently active persona' : undefined}
    >
      Delete Persona
    </Button>
  );
}