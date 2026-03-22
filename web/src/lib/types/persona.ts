import type { LMEFProfile } from './lmef';

export interface Persona {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  icon?: string;
  is_default: boolean;
  lmef_profile_id: string;
  allowed_models: string[];
  created_at: string;
  updated_at: string;
}

export interface CreatePersonaDto {
  name: string;
  description?: string;
  icon?: string;
  is_default?: boolean;
  allowed_models?: string[];
}

export interface UpdatePersonaDto {
  name?: string;
  description?: string;
  icon?: string;
  is_default?: boolean;
  allowed_models?: string[];
}

export interface PersonaWithProfile extends Persona {
  lmef_profile: LMEFProfile;
}
