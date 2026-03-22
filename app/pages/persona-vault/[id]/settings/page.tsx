'use client';

import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import PersonaPreferencesForm from '@/components/persona-vault/PersonaPreferencesForm';
import { Spinner } from '@/components/ui/Spinner';
import { personaApi } from '@/lib/api/personas';
import type { PersonaPreferences } from '@/types/persona';

interface PersonaSettingsPageProps {
  params: {
    id: string;
  };
}

async function PersonaSettingsContent({ personaId }: { personaId: string }) {
  let persona;
  try {
    persona = await personaApi.getPersona(personaId);
  } catch {
    notFound();
  }

  return (
    <PersonaPreferencesFormWrapper
      personaId={personaId}
      initialPreferences={persona.preferences}
      personaName={persona.name}
    />
  );
}

// Client component wrapper to handle onSaved callback
'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import type { PersonaPreferences } from '@/types/persona';

function PersonaPreferencesFormWrapper({
  personaId,
  initialPreferences,
  personaName,
}: {
  personaId: string;
  initialPreferences: PersonaPreferences;
  personaName: string;
}) {
  const router = useRouter();

  const handleSaved = (prefs: PersonaPreferences) => {
    toast.success(`Preferences saved for ${personaName}`);
    router.refresh();
  };

  return (
    <PersonaPreferencesForm
      personaId={personaId}
      initialPreferences={initialPreferences}
      onSaved={handleSaved}
    />
  );
}

export default function PersonaSettingsPage({ params }: PersonaSettingsPageProps) {
  const { id } = params;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Page Header */}
        <div className="mb-8">
          <nav className="flex items-center space-x-2 text-sm text-gray-400 mb-4">
            <a
              href="/persona-vault"
              className="hover:text-gray-200 transition-colors"
            >
              PersonaVault
            </a>
            <span>/</span>
            <a
              href={`/persona-vault/${id}`}
              className="hover:text-gray-200 transition-colors"
            >
              Persona
            </a>
            <span>/</span>
            <span className="text-gray-200">Settings</span>
          </nav>

          <h1 className="text-2xl font-bold text-white">Persona Preferences</h1>
          <p className="mt-1 text-sm text-gray-400">
            Configure how this persona communicates and behaves. Changes apply to all
            future interactions using this persona.
          </p>
        </div>

        {/* Settings Form */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 shadow-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-800 bg-gray-900/80">
            <h2 className="text-base font-semibold text-white">Communication &amp; Behavior</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              These settings shape the LMEF profile injected into this persona's session context.
            </p>
          </div>

          <div className="px-6 py-6">
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16">
                  <Spinner size="lg" className="text-indigo-500" />
                </div>
              }
            >
              <PersonaSettingsContent personaId={id} />
            </Suspense>
          </div>
        </div>

        {/* Info Box */}
        <div className="mt-6 rounded-lg border border-indigo-900/50 bg-indigo-950/30 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex-shrink-0">
              <svg
                className="h-5 w-5 text-indigo-400"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
                />
              </svg>
            </div>
            <div>
              <p className="text-sm font-medium text-indigo-300">About Persona Preferences</p>
              <p className="mt-1 text-xs text-indigo-400/80 leading-relaxed">
                Preferences are injected into this persona's Language Model Embedding Framework (LMEF)
                profile and apply only within this persona's isolated namespace. Changes do not affect
                other personas or your global account settings.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}