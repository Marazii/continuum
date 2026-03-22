export type IsolationStatus = 'verified' | 'pending' | 'failed';

export interface IsolationProof {
  namespaceHash: string;
  algorithm: string;
  verifiedAt: string;
  status: IsolationStatus;
}

export interface PersonaPreferences {
  communicationStyle: 'formal' | 'casual' | 'technical' | 'concise';
  responseLength: 'brief' | 'balanced' | 'detailed';
  focusDomains: string[];
  avoidTopics: string[];
  customSystemNote: string;
}

export interface LMEFProfileSummary {
  factualProfileCount: number;
  reasoningStyleSet: boolean;
  communicationProfileSet: boolean;
  knowledgeGraphNodeCount: number;
  emotionalFingerprintSet: boolean;
  lastUpdated: string;
}

export interface Persona {
  id: string;
  userId: string;
  name: string;
  avatarColor: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lmefProfile: LMEFProfileSummary;
  preferences: PersonaPreferences;
}

export interface PersonaDetail extends Persona {
  isolationProof: IsolationProof;
}

export interface CreatePersonaPayload {
  name: string;
  preferences: Partial<PersonaPreferences>;
}

export interface UpdatePersonaPayload {
  name?: string;
  avatarColor?: string;
}

export interface ActivatePersonaResponse {
  activatedPersonaId: string;
  sessionToken: string;
  lmefInjected: boolean;
}

export interface UpdatePreferencesPayload {
  communicationStyle?: PersonaPreferences['communicationStyle'];
  responseLength?: PersonaPreferences['responseLength'];
  focusDomains?: string[];
  avoidTopics?: string[];
  customSystemNote?: string;
}

export interface PersonaListResponse {
  personas: Persona[];
}

export interface PersonaDeleteResponse {
  success: boolean;
  deletedPersonaId: string;
}