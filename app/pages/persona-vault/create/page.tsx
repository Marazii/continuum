'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import PersonaCreateForm from '@/components/persona-vault/PersonaCreateForm';
import { Persona } from '@/types/persona';

export default function PersonaCreatePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const handleSuccess = (persona: Persona) => {
    queryClient.invalidateQueries({ queryKey: ['personas'] });
    router.push(`/pages/persona-vault/${persona.id}`);
  };

  const handleCancel = () => {
    router.push('/pages/persona-vault');
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-2xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={handleCancel}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm mb-6"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to PersonaVault
          </button>

          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center">
              <svg
                className="w-5 h-5 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Create New Persona</h1>
              <p className="text-gray-400 text-sm">
                Define a cryptographically isolated identity with its own LMEF profile
              </p>
            </div>
          </div>
        </div>

        {/* Info Banner */}
        <div className="mb-6 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 flex gap-3">
          <svg
            className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div className="text-sm text-indigo-300">
            <p className="font-medium mb-0.5">Cryptographic Isolation</p>
            <p className="text-indigo-400">
              Each persona receives a unique namespace hash, ensuring complete data isolation
              between your identities. Memories, preferences, and behavioral profiles never
              cross persona boundaries.
            </p>
          </div>
        </div>

        {/* Form Card */}
        <div className="rounded-xl border border-gray-800 bg-gray-900 shadow-xl">
          <PersonaCreateForm onSuccess={handleSuccess} onCancel={handleCancel} />
        </div>

        {/* Footer Note */}
        <p className="mt-4 text-center text-xs text-gray-600">
          Personas are isolated using HMAC-SHA256 namespace hashing. Isolation proof is
          generated automatically upon creation.
        </p>
      </div>
    </div>
  );
}