export interface Persona {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  lmefProfileId: string | null;
  encryptionKeyId: string;
  isActive: boolean;
  isDeleted: boolean;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface PersonaWithProfile extends Persona {
  lmefProfile: LmefProfileSnapshot | null;
}

export interface LmefProfileSnapshot {
  id: string;
  version: number;
  factual_profile: Record<string, unknown>;
  reasoning_style: Record<string, unknown>;
  communication_profile: Record<string, unknown>;
  knowledge_graph: Record<string, unknown>;
  emotional_fingerprint: Record<string, unknown>;
  privacy_metadata: Record<string, unknown>;
}

export interface CreatePersonaDto {
  name: string;
  description?: string;
  metadata?: Record<string, unknown>;
  cloneFromPersonaId?: string;
}

export interface UpdatePersonaDto {
  name?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export interface ActivePersonaContext {
  personaId: string;
  userId: string;
  lmefProfileId: string | null;
  encryptionKeyId: string;
  activatedAt: Date;
}

export interface AuditEntry {
  eventType: 'PERSONA_CREATED' | 'PERSONA_UPDATED' | 'PERSONA_DELETED' | 'PERSONA_SWITCHED' | 'ISOLATION_CHECK';
  userId: string;
  personaId: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

export enum PersonaErrorCode {
  NOT_FOUND = 'PERSONA_NOT_FOUND',
  FORBIDDEN = 'PERSONA_FORBIDDEN',
  DUPLICATE_NAME = 'PERSONA_DUPLICATE_NAME',
  CLONE_SOURCE_NOT_FOUND = 'PERSONA_CLONE_SOURCE_NOT_FOUND',
  KEY_DERIVATION_FAILED = 'PERSONA_KEY_DERIVATION_FAILED',
  VALIDATION_ERROR = 'PERSONA_VALIDATION_ERROR',
}

export class PersonaError extends Error {
  public code: PersonaErrorCode;

  constructor(code: PersonaErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'PersonaError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}