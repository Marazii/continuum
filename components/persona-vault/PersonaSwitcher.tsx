components/persona-vault/PersonaSwitcher.tsx
import React, { useRef, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePersonaStore } from '@/store/personaStore';
import { personaApi } from '@/lib/api/personas';
import { Persona } from '@/types/persona';
import apiClient from '@/lib/api/client';

// ─── Spinner ──────────────────────────────────────────────────────────────────
const Spinner: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'sm' }) => {
  const dim = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <svg
      className={`animate-spin ${dim} text-current`}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
};

// ─── Avatar ───────────────────────────────────────────────────────────────────
const Avatar: React.FC<{
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, color, size = 'md' }) => {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const dims: Record<string, string> = {
    sm: 'h-7 w-7 text-xs',
    md: 'h-9 w-9 text-sm',
    lg: 'h-11 w-11 text-base',
  };

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-semibold text-white select-none flex-shrink-0 ${dims[size]}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {initials || '?'}
    </span>
  );
};

// ─── Toast (minimal inline) ───────────────────────────────────────────────────
interface ToastState {
  message: string;
  type: 'success' | 'error';
  id: number;
}

let toastCounter = 0;

function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  const show = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = ++toastCounter;
    setToast({ message, type, id });
    setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3000);
  }, []);

  return { toast, show };
}

// ─── useClickOutside ──────────────────────────────────────────────────────────
function useClickOutside<T extends HTMLElement>(
  ref: React.RefObject<T>,
  handler: () => void,
  enabled: boolean
) {
  useEffect(() => {
    if (!enabled) return;

    function onMouseDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        handler();
      }
    }

    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [ref, handler, enabled]);
}

// ─── ChevronIcon ──────────────────────────────────────────────────────────────
const ChevronUpIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z"
      clipRule="evenodd"
    />
  </svg>
);

const ChevronDownIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
      clipRule="evenodd"
    />
  </svg>
);

const ExternalLinkIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z" />
    <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z" />
  </svg>
);

// ─── PersonaSwitcher ──────────────────────────────────────────────────────────
export const PersonaSwitcher: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const { toast, show: showToast } = useToast();

  const {
    activePersona,
    activePersonaId,
    personas,
    isSwitching,
    setPersonas,
    setActivePersona,
    setIsSwitching,
  } = usePersonaStore();

  // ── Fetch personas list ──────────────────────────────────────────────────
  const { isLoading: isLoadingPersonas } = useQuery({
    queryKey: ['personas'],
    queryFn: personaApi.listPersonas,
    onSuccess: (data: Persona[]) => {
      setPersonas(data);
      // Sync active persona object from the list
      if (activePersonaId) {
        const found = data.find((p) => p.id === activePersonaId);
        if (found) setActivePersona(found);
      } else {
        // If no active persona in store, pick the one flagged isActive from the API
        const active = data.find((p) => p.isActive);
        if (active) setActivePersona(active);
      }
    },
    refetchOnWindowFocus: false,
    retry: 2,
  });

  // ── Activate mutation ────────────────────────────────────────────────────
  const { mutate: activatePersona, variables: switchingToId } = useMutation({
    mutationFn: (id: string) => personaApi.activatePersona(id),
    onMutate: () => {
      setIsSwitching(true);
    },
    onSuccess: (data, id) => {
      // Update Authorization header in apiClient if sessionToken returned
      if (data.sessionToken) {
        apiClient.defaults.headers.common['Authorization'] = `Bearer ${data.sessionToken}`;
      }

      // Find the persona from store and mark it active
      const switched = personas.find((p) => p.id === id);
      if (switched) {
        const updatedPersona: Persona = { ...switched, isActive: true };
        setActivePersona(updatedPersona);

        // Also update the personas list in store to reflect isActive flags
        const updatedPersonas = personas.map((p) =>
          p.id === id ? { ...p, isActive: true } : { ...p, isActive: false }
        );
        setPersonas(updatedPersonas);
      }

      // Invalidate personas cache
      queryClient.invalidateQueries({ queryKey: ['personas'] });

      showToast(`Switched to ${switched?.name ?? 'persona'}`, 'success');
      setIsOpen(false);
    },
    onError: () => {
      showToast('Failed to switch persona. Please try again.', 'error');
    },
    onSettled: () => {
      setIsSwitching(false);
    },
  });

  // ── Outside click collapse ───────────────────────────────────────────────
  useClickOutside(containerRef, () => setIsOpen(false), isOpen);

  // ── Keyboard: close on Escape ────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // ── Don't render if no personas ─────────────────────────────────────────
  if (!isLoadingPersonas && personas.length === 0) {
    return null;
  }

  const handleToggle = () => {
    if (!isSwitching) setIsOpen((prev) => !prev);
  };

  const handleActivate = (persona: Persona) => {
    if (persona.id === activePersonaId || isSwitching) return;
    activatePersona(persona.id);
  };

  // Sort: active first, then alphabetically
  const sortedPersonas = [...personas].sort((a, b) => {
    if (a.id === activePersonaId) return -1;
    if (b.id === activePersonaId) return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <>
      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-24 right-4 z-[60] px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium text-white transition-all duration-300 ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Floating container */}
      <div
        ref={containerRef}
        className="fixed bottom-4 right-4 z-50 flex flex-col items-end"
        role="region"
        aria-label="Persona switcher"
      >
        {/* Dropdown panel */}
        {isOpen && (
          <div
            className="mb-2 w-72 rounded-xl border border-gray-200 bg-white shadow-2xl overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Switch active persona"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Your Personas
              </p>
            </div>

            {/* Persona list */}
            <ul className="max-h-72 overflow-y-auto divide-y divide-gray-100" role="list">
              {sortedPersonas.map((persona) => {
                const isActive = persona.id === activePersonaId;
                const isSwitchingToThis = isSwitching && switchingToId === persona.id;

                return (
                  <li
                    key={persona.id}
                    className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                      isActive
                        ? 'bg-indigo-50'
                        : 'hover:bg-gray-50 cursor-pointer'
                    }`}
                  >
                    {/* Avatar */}
                    <Avatar
                      name={persona.name}
                      color={persona.avatarColor}
                      size="sm"
                    />

                    {/* Name + status */}
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          isActive ? 'text-indigo-700' : 'text-gray-900'
                        }`}
                      >
                        {persona.name}
                      </p>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block"
                            aria-hidden="true"
                          />
                          Active
                        </span>
                      )}
                    </div>

                    {/* Activate button */}
                    {!isActive && (
                      <button
                        type="button"
                        disabled={isSwitching}
                        onClick={() => handleActivate(persona)}
                        className="flex-shrink-0 inline-flex items-center justify-center rounded-md px-2.5 py-1 text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        aria-label={`Activate persona ${persona.name}`}
                      >
                        {isSwitchingToThis ? (
                          <Spinner size="sm" />
                        ) : (
                          'Switch'
                        )}
                      </button>
                    )}

                    {/* Active checkmark */}
                    {isActive && (
                      <svg
                        className="h-4 w-4 text-indigo-600 flex-shrink-0"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </li>
                );
              })}

              {isLoadingPersonas && (
                <li className="flex items-center justify-center py-6">
                  <Spinner size="md" />
                </li>
              )}
            </ul>

            {/* Footer: manage link */}
            <div className="px-4 py-3 border-t border-gray-100 bg-gray-50">
              <Link
                href="/persona-vault"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                Manage Personas
              </Link>
            </div>
          </div>
        )}

        {/* Trigger button */}
        <button
          type="button"
          onClick={handleToggle}
          disabled={isSwitching && !isOpen}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label={
            activePersona
              ? `Active persona: ${activePersona.name}. Click to switch.`
              : 'Persona switcher'
          }
          className={`
            group flex items-center gap-2.5 rounded-full shadow-lg px-3 py-2
            bg-white border border-gray-200
            hover:border-indigo-300 hover:shadow-xl
            focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2
            disabled:opacity-60 disabled:cursor-not-allowed
            transition-all duration-200
            ${isOpen ? 'border-indigo-400 ring-2 ring-indigo-200' : ''}
          `}
        >
          {/* Avatar or loading */}
          {isSwitching ? (
            <span className="h-7 w-7 flex items-center justify-center rounded-full bg-indigo-100">
              <Spinner size="sm" />
            </span>
          ) : activePersona ? (
            <Avatar
              name={activePersona.name}
              color={activePersona.avatarColor}
              size="sm"
            />
          ) : (
            <span className="h-7 w-7 rounded-full bg-gray-200 flex items-center justify-center">
              <svg
                className="h-4 w-4 text-gray-400"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                  clipRule="evenodd"
                />
              </svg>
            </span>
          )}

          {/* Name */}
          <span className="max-w-[120px] truncate text-sm font-medium text-gray-700 group-hover:text-gray-900">
            {activePersona?.name ?? 'Select Persona'}
          </span>

          {/* Chevron */}
          {isOpen ? (
            <ChevronUpIcon className="h-4 w-4 text-gray-400 flex-shrink-0" />
          ) : (
            <ChevronDownIcon className="h-4 w-4 text-gray-400 flex-shrink-0" />
          )}
        </button>
      </div>
    </>
  );
};

export default PersonaSwitcher;