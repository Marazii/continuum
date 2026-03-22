import apiClient from './client';
import {
  Persona,
  PersonaDetail,
  CreatePersonaPayload,
  UpdatePersonaPayload,
  ActivatePersonaResponse,
  IsolationProof,
  PersonaPreferences,
} from '@/types/persona';

export const personaApi = {
  listPersonas: async (): Promise<Persona[]> => {
    const response = await apiClient.get<Persona[]>('/api/personas');
    return response.data;
  },

  createPersona: async (payload: CreatePersonaPayload): Promise<Persona> => {
    const response = await apiClient.post<Persona>('/api/personas', payload);
    return response.data;
  },

  getPersona: async (id: string): Promise<PersonaDetail> => {
    const response = await apiClient.get<PersonaDetail>(`/api/personas/${id}`);
    return response.data;
  },

  updatePersona: async (id: string, payload: UpdatePersonaPayload): Promise<Persona> => {
    const response = await apiClient.put<Persona>(`/api/personas/${id}`, payload);
    return response.data;
  },

  deletePersona: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/personas/${id}`);
  },

  activatePersona: async (id: string): Promise<ActivatePersonaResponse> => {
    const response = await apiClient.post<ActivatePersonaResponse>(`/api/personas/${id}/activate`);
    return response.data;
  },

  getIsolationProof: async (id: string): Promise<IsolationProof> => {
    const response = await apiClient.get<IsolationProof>(`/api/personas/${id}/isolation`);
    return response.data;
  },

  updatePreferences: async (id: string, prefs: Partial<PersonaPreferences>): Promise<PersonaPreferences> => {
    const response = await apiClient.put<PersonaPreferences>(`/api/personas/${id}/preferences`, prefs);
    return response.data;
  },
};