import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Persona } from '@/types/persona';

interface PersonaStore {
  activePersonaId: string | null;
  activePersona: Persona | null;
  personas: Persona[];
  isSwitching: boolean;

  setPersonas: (personas: Persona[]) => void;
  setActivePersona: (persona: Persona) => void;
  setIsSwitching: (v: boolean) => void;
  clearPersonas: () => void;
}

export const usePersonaStore = create<PersonaStore>()(
  persist(
    (set) => ({
      activePersonaId: null,
      activePersona: null,
      personas: [],
      isSwitching: false,

      setPersonas: (personas: Persona[]) =>
        set((state) => {
          const activePersona =
            state.activePersonaId != null
              ? personas.find((p) => p.id === state.activePersonaId) ?? state.activePersona
              : state.activePersona;
          return { personas, activePersona };
        }),

      setActivePersona: (persona: Persona) =>
        set({
          activePersona: persona,
          activePersonaId: persona.id,
        }),

      setIsSwitching: (v: boolean) => set({ isSwitching: v }),

      clearPersonas: () =>
        set({
          activePersonaId: null,
          activePersona: null,
          personas: [],
          isSwitching: false,
        }),
    }),
    {
      name: 'persona-vault-state',
      storage: createJSONStorage(() => localStorage),
      // Only persist activePersonaId — not full persona objects or transient state
      partialize: (state) => ({
        activePersonaId: state.activePersonaId,
      }),
    }
  )
);