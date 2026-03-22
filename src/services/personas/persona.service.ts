import { v4 as uuidv4 } from 'uuid';
import prisma from '../../db/client';
import {
  Persona,
  CreatePersonaDto,
  UpdatePersonaDto,
  PersonaWithProfile,
  ActivePersonaContext,
  AuditEntry,
  PersonaError,
  PersonaErrorCode,
  LmefProfileSnapshot,
} from './persona.types';
import { derivePersonaKey, encryptKeyMaterial } from './persona.crypto';
import { lmefService } from '../lmef/lmef.service';

function mapPrismaPersona(row: any): Persona {
  return {
    id: row.id,
    userId: row.user_id ?? row.userId,
    name: row.name,
    description: row.description ?? null,
    lmefProfileId: row.lmef_profile_id ?? row.lmefProfileId ?? null,
    encryptionKeyId: row.encryption_key_id ?? row.encryptionKeyId ?? '',
    isActive: row.is_active ?? row.isActive ?? false,
    isDeleted: row.is_deleted ?? row.isDeleted ?? false,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: row.created_at ?? row.createdAt,
    updatedAt: row.updated_at ?? row.updatedAt,
  };
}

function mapLmefSnapshot(profile: any): LmefProfileSnapshot | null {
  if (!profile) return null;
  return {
    id: profile.id,
    version: profile.version ?? 1,
    factual_profile: profile.factual_profile ?? profile.factualProfile ?? {},
    reasoning_style: profile.reasoning_style ?? profile.reasoningStyle ?? {},
    communication_profile: profile.communication_profile ?? profile.communicationProfile ?? {},
    knowledge_graph: profile.knowledge_graph ?? profile.knowledgeGraph ?? {},
    emotional_fingerprint: profile.emotional_fingerprint ?? profile.emotionalFingerprint ?? {},
    privacy_metadata: profile.privacy_metadata ?? profile.privacyMetadata ?? {},
  };
}

class PersonaService {
  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  async createPersona(userId: string, dto: CreatePersonaDto): Promise<PersonaWithProfile> {
    // Validate input
    if (!dto.name || dto.name.trim().length === 0 || dto.name.trim().length > 100) {
      throw new PersonaError(
        PersonaErrorCode.VALIDATION_ERROR,
        'Persona name must be between 1 and 100 characters',
      );
    }
    if (dto.description && dto.description.length > 500) {
      throw new PersonaError(
        PersonaErrorCode.VALIDATION_ERROR,
        'Description must not exceed 500 characters',
      );
    }

    // Check duplicate name for this user
    const existing = await prisma.personas.findFirst({
      where: {
        user_id: userId,
        name: dto.name.trim(),
        is_deleted: false,
      },
    });
    if (existing) {
      throw new PersonaError(
        PersonaErrorCode.DUPLICATE_NAME,
        `A persona named "${dto.name}" already exists`,
      );
    }

    const personaId = uuidv4();

    // Derive and encrypt isolation key
    let keyId: string;
    let encryptedKey: string;
    try {
      const keyMaterial = await this.derivePersonaKey(userId, personaId);
      keyId = keyMaterial.keyId;
      encryptedKey = keyMaterial.encryptedKey;
    } catch (err) {
      throw new PersonaError(
        PersonaErrorCode.KEY_DERIVATION_FAILED,
        `Failed to derive persona key: ${(err as Error).message}`,
      );
    }

    // Resolve LMEF profile — clone or create blank
    let lmefProfileId: string | null = null;
    let lmefProfile: LmefProfileSnapshot | null = null;

    if (dto.cloneFromPersonaId) {
      // Verify the clone source belongs to this user
      const sourcePersona = await this.assertOwnership(userId, dto.cloneFromPersonaId);
      if (!sourcePersona.lmefProfileId) {
        throw new PersonaError(
          PersonaErrorCode.CLONE_SOURCE_NOT_FOUND,
          'Clone source persona has no LMEF profile to clone',
        );
      }
      // Clone the profile
      const cloned = await lmefService.cloneProfile(sourcePersona.lmefProfileId, userId);
      lmefProfileId = cloned.id;
      lmefProfile = mapLmefSnapshot(cloned);
    } else {
      // Create a blank LMEF profile
      const blank = await lmefService.createProfile(userId, {
        factual_profile: {},
        reasoning_style: {},
        communication_profile: {},
        knowledge_graph: {},
        emotional_fingerprint: {},
        privacy_metadata: {},
      });
      lmefProfileId = blank.id;
      lmefProfile = mapLmefSnapshot(blank);
    }

    // Persist persona
    const now = new Date();
    const created = await prisma.personas.create({
      data: {
        id: personaId,
        user_id: userId,
        name: dto.name.trim(),
        description: dto.description ?? null,
        lmef_profile_id: lmefProfileId,
        encryption_key_id: keyId,
        encryption_key_enc: encryptedKey,
        is_active: false,
        is_deleted: false,
        metadata: (dto.metadata as any) ?? {},
        created_at: now,
        updated_at: now,
      },
    });

    await this.auditLog({
      eventType: 'PERSONA_CREATED',
      userId,
      personaId,
      metadata: { name: dto.name },
      timestamp: now,
    });

    const persona = mapPrismaPersona(created);
    return { ...persona, lmefProfile };
  }

  async listPersonas(userId: string): Promise<Persona[]> {
    const rows = await prisma.personas.findMany({
      where: {
        user_id: userId,
        is_deleted: false,
      },
      orderBy: { created_at: 'asc' },
    });
    return rows.map(mapPrismaPersona);
  }

  async getPersona(userId: string, personaId: string): Promise<PersonaWithProfile> {
    const persona = await this.assertOwnership(userId, personaId);

    let lmefProfile: LmefProfileSnapshot | null = null;
    if (persona.lmefProfileId) {
      try {
        const profile = await lmefService.getProfile(persona.lmefProfileId);
        lmefProfile = mapLmefSnapshot(profile);
      } catch {
        // Profile might not exist yet; return null gracefully
        lmefProfile = null;
      }
    }

    return { ...persona, lmefProfile };
  }

  async updatePersona(
    userId: string,
    personaId: string,
    dto: UpdatePersonaDto,
  ): Promise<Persona> {
    await this.assertOwnership(userId, personaId);

    if (dto.name !== undefined) {
      if (dto.name.trim().length === 0 || dto.name.trim().length > 100) {
        throw new PersonaError(
          PersonaErrorCode.VALIDATION_ERROR,
          'Persona name must be between 1 and 100 characters',
        );
      }
      // Check duplicate name (excluding current persona)
      const duplicate = await prisma.personas.findFirst({
        where: {
          user_id: userId,
          name: dto.name.trim(),
          is_deleted: false,
          NOT: { id: personaId },
        },
      });
      if (duplicate) {
        throw new PersonaError(
          PersonaErrorCode.DUPLICATE_NAME,
          `A persona named "${dto.name}" already exists`,
        );
      }
    }

    if (dto.description !== undefined && dto.description !== null && dto.description.length > 500) {
      throw new PersonaError(
        PersonaErrorCode.VALIDATION_ERROR,
        'Description must not exceed 500 characters',
      );
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date(),
    };
    if (dto.name !== undefined) updateData['name'] = dto.name.trim();
    if (dto.description !== undefined) updateData['description'] = dto.description;
    if (dto.metadata !== undefined) updateData['metadata'] = dto.metadata as any;

    const updated = await prisma.personas.update({
      where: { id: personaId },
      data: updateData as any,
    });

    await this.auditLog({
      eventType: 'PERSONA_UPDATED',
      userId,
      personaId,
      metadata: { fields: Object.keys(dto) },
      timestamp: new Date(),
    });

    return mapPrismaPersona(updated);
  }

  async deletePersona(userId: string, personaId: string): Promise<void> {
    const persona = await this.assertOwnership(userId, personaId);

    const now = new Date();
    await prisma.personas.update({
      where: { id: personaId },
      data: {
        is_deleted: true,
        is_active: false,
        updated_at: now,
      } as any,
    });

    await this.auditLog({
      eventType: 'PERSONA_DELETED',
      userId,
      personaId,
      metadata: { wasActive: persona.isActive },
      timestamp: now,
    });
  }

  async switchPersona(userId: string, personaId: string): Promise<ActivePersonaContext> {
    const persona = await this.assertOwnership(userId, personaId);

    const now = new Date();

    // Atomically deactivate all other personas and activate the target
    await prisma.$transaction([
      prisma.personas.updateMany({
        where: {
          user_id: userId,
          is_deleted: false,
          NOT: { id: personaId },
        },
        data: {
          is_active: false,
          updated_at: now,
        } as any,
      }),
      prisma.personas.update({
        where: { id: personaId },
        data: {
          is_active: true,
          updated_at: now,
        } as any,
      }),
    ]);

    await this.auditLog({
      eventType: 'PERSONA_SWITCHED',
      userId,
      personaId,
      metadata: { activatedAt: now.toISOString() },
      timestamp: now,
    });

    return {
      personaId: persona.id,
      userId,
      lmefProfileId: persona.lmefProfileId,
      encryptionKeyId: persona.encryptionKeyId,
      activatedAt: now,
    };
  }

  async getActivePersona(userId: string): Promise<PersonaWithProfile | null> {
    const row = await prisma.personas.findFirst({
      where: {
        user_id: userId,
        is_active: true,
        is_deleted: false,
      },
    });

    if (!row) return null;

    const persona = mapPrismaPersona(row);
    let lmefProfile: LmefProfileSnapshot | null = null;

    if (persona.lmefProfileId) {
      try {
        const profile = await lmefService.getProfile(persona.lmefProfileId);
        lmefProfile = mapLmefSnapshot(profile);
      } catch {
        lmefProfile = null;
      }
    }

    return { ...persona, lmefProfile };
  }

  // -----------------------------------------------------------------------
  // Private helpers
  // -----------------------------------------------------------------------

  private async derivePersonaKey(
    userId: string,
    personaId: string,
  ): Promise<{ keyId: string; encryptedKey: string }> {
    const { keyId, rawKey } = await derivePersonaKey(userId, personaId);
    const encryptedKey = await encryptKeyMaterial(rawKey);
    return { keyId, encryptedKey };
  }

  private async assertOwnership(userId: string, personaId: string): Promise<Persona> {
    const row = await prisma.personas.findUnique({
      where: { id: personaId },
    });

    if (!row || row.is_deleted) {
      throw new PersonaError(
        PersonaErrorCode.NOT_FOUND,
        `Persona ${personaId} not found`,
      );
    }

    const ownerId = (row as any).user_id ?? (row as any).userId;
    if (ownerId !== userId) {
      throw new PersonaError(
        PersonaErrorCode.FORBIDDEN,
        'You do not have permission to access this persona',
      );
    }

    return mapPrismaPersona(row);
  }

  private async auditLog(entry: AuditEntry): Promise<void> {
    try {
      await prisma.isolation_audit_log.create({
        data: {
          id: uuidv4(),
          event_type: entry.eventType,
          user_id: entry.userId,
          persona_id: entry.personaId,
          metadata: (entry.metadata as any) ?? {},
          timestamp: entry.timestamp,
        } as any,
      });
    } catch (err) {
      // Audit log failures must not break the main flow — log to stderr
      console.error('[PersonaService] auditLog error:', err);
    }
  }
}

export const personaService = new PersonaService();