app/pages/persona-vault/page.tsx
'use client';

import React, { useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { personaApi } from '@/lib/api/personas';
import { usePersonaStore } from '@/store/personaStore';
import { PersonaCard } from '@/components/persona-vault/PersonaCard';
import { Spinner } from '@/components/ui/Spinner';
import { Button } from '@/components/ui/Button';
import { Persona, ActivatePersonaResponse } from '@/types/persona';

export default function PersonaVaultPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { activePersonaId, isSwitching, setPersonas, setActivePersona, setIsSwitching } =
    usePersonaStore();

  const {
    data: personas,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<Persona[], Error>({
    queryKey: ['personas'],
    queryFn: personaApi.listPersonas,
    onSuccess: (data: Persona[]) => {
      setPersonas(data);
    },
  });

  const activateMutation = useMutation<ActivatePersonaResponse, Error, string>({
    mutationFn: (id: string) => personaApi.activatePersona(id),
    onMutate: () => {
      setIsSwitching(true);
    },
    onSuccess: (response: ActivatePersonaResponse) => {
      const activated = (personas ?? []).find((p) => p.id === response.activatedPersonaId);
      if (activated) {
        setActivePersona({ ...activated, isActive: true });
      }
      queryClient.invalidateQueries({ queryKey: ['personas'] });
    },
    onError: (err: Error) => {
      console.error('Failed to activate persona:', err);
    },
    onSettled: () => {
      setIsSwitching(false);
    },
  });

  const deleteMutation = useMutation<void, Error, string>({
    mutationFn: (id: string) => personaApi.deletePersona(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personas'] });
    },
    onError: (err: Error) => {
      console.error('Failed to delete persona:', err);
    },
  });

  const handleActivate = useCallback(
    (id: string) => {
      if (!isSwitching) {
        activateMutation.mutate(id);
      }
    },
    [activateMutation, isSwitching]
  );

  const handleViewDetail = useCallback(
    (id: string) => {
      router.push(`/pages/persona-vault/${id}`);
    },
    [router]
  );

  const handleDelete = useCallback(
    (id: string) => {
      deleteMutation.mutate(id);
    },
    [deleteMutation]
  );

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Page Header */}
      <div className="border-b border-gray-800 bg-gray-900">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">Persona Vault</h1>
              <p className="mt-1 text-sm text-gray-400">
                Manage your cognitive personas with cryptographic isolation
              </p>
            </div>
            <Link href="/pages/persona-vault/create">
              <Button variant="primary" size="md">
                <svg
                  className="mr-2 h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                New Persona
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Loading State */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-24">
            <Spinner size="lg" />
            <p className="mt-4 text-sm text-gray-400">Loading your personas...</p>
          </div>
        )}

        {/* Error State */}
        {isError && !isLoading && (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="rounded-lg border border-red-800 bg-red-900/20 px-6 py-8 text-center">
              <svg
                className="mx-auto mb-4 h-12 w-12 text-red-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                />
              </svg>
              <h3 className="mb-2 text-lg font-semibold text-red-300">Failed to Load Personas</h3>
              <p className="mb-4 text-sm text-red-400">
                {error?.message ?? 'An unexpected error occurred. Please try again.'}
              </p>
              <Button variant="secondary" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !isError && personas && personas.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="rounded-2xl border border-gray-800 bg-gray-900 px-8 py-12 text-center">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-indigo-900/30 ring-1 ring-indigo-700/50">
                <svg
                  className="h-10 w-10 text-indigo-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                  />
                </svg>
              </div>
              <h3 className="mb-2 text-xl font-semibold text-white">No Personas Yet</h3>
              <p className="mb-6 max-w-sm text-sm text-gray-400">
                Create your first persona to get started. Each persona maintains a separate
                cognitive identity with cryptographic isolation.
              </p>
              <Link href="/pages/persona-vault/create">
                <Button variant="primary" size="md">
                  Create Your First Persona
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Personas Grid */}
        {!isLoading && !isError && personas && personas.length > 0 && (
          <>
            {/* Stats bar */}
            <div className="mb-6 flex items-center gap-6">
              <div className="text-sm text-gray-400">
                <span className="font-semibold text-white">{personas.length}</span>{' '}
                {personas.length === 1 ? 'persona' : 'personas'}
              </div>
              {activePersonaId && (
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>
                  Active:{' '}
                  <span className="font-medium text-emerald-300">
                    {personas.find((p) => p.id === activePersonaId)?.name ?? 'Unknown'}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {personas.map((persona) => (
                <PersonaCard
                  key={persona.id}
                  persona={persona}
                  isActive={persona.id === activePersonaId || persona.isActive}
                  onActivate={handleActivate}
                  onViewDetail={handleViewDetail}
                  onDelete={handleDelete}
                  isSwitching={
                    isSwitching && activateMutation.variables === persona.id
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}