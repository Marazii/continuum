import { v4 as uuidv4 } from 'uuid';
import { pool } from '../../../db';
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

function mapRow(row: any): Persona {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description ?? null,
    lmefProfileId: row.lmef_profile_id ?? null,
    encryptionKeyId: row.encryption_key_id ?? '',
    isActive: row.is_active ?? false,
    isDeleted: row.is_deleted ?? false,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLmefSnapshot(profile: any): LmefProfileSnapshot | null {
  if (!profile) return null;
  return {
    id: profile.id,
    version: profile.version ?? 1,
    factual_profile: profile.factual_profile ?? {},
    reasoning_style: profile.reasoning_style ?? {},
    communication_profile: profile.communication_profile ?? {},
    knowledge_graph: profile.knowledge_graph ?? {},
    emotional_fingerprint: profile.emotional_fingerprint ?? {},
    privacy_metadata: profile.privacy_metadata ?? {},
  };
}

class PersonaService {
  async createPersona(userId: string, dto: CreatePersonaDto): Promise<PersonaWithProfile> {
    if (!dto.name || dto.name.trim().length === 0 || dto.name.trim().length > 100) {
      throw new PersonaError(PersonaErrorCode.VALIDATION_ERROR, 'Persona name must be between 1 and 100 characters');
    }
    if (dto.description && dto.description.length > 500) {
      throw new PersonaError(PersonaErrorCode.VALIDATION_ERROR, 'Description must not exceed 500 characters');
    }

    // Check duplicate name
    const { rows: dupes } = await pool.query(
      `SELECT id FROM personas WHERE user_id = $1 AND name = $2 AND is_deleted = false LIMIT 1`,
      [userId, dto.name.trim()]
    );
    if (dupes.length > 0) {
      throw new PersonaError(PersonaErrorCode.DUPLICATE_NAME, `A persona named "${dto.name}" already exists`);
    }

    const personaId = uuidv4();
    const now = new Date();

    // Create a blank LMEF profile for this persona
    const { rows: profileRows } = await pool.query(
      `INSERT INTO lmef_profiles (id, user_id, version, is_primary, factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint, privacy_metadata, created_at, updated_at)
       VALUES ($1, $2, 1, false, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, $3, $3)
       RETURNING *`,
      [uuidv4(), userId, now]
    );
    const lmefProfileId = profileRows[0]?.id ?? null;
    const lmefProfile = mapLmefSnapshot(profileRows[0]);

    // Create persona
    const { rows } = await pool.query(
      `INSERT INTO personas (id, user_id, name, description, lmef_profile_id, encryption_key_id, is_active, is_deleted, metadata, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, false, false, $7, $8, $8)
       RETURNING *`,
      [personaId, userId, dto.name.trim(), dto.description ?? null, lmefProfileId, uuidv4(), JSON.stringify(dto.metadata ?? {}), now]
    );

    await this.auditLog({ eventType: 'PERSONA_CREATED', userId, personaId, metadata: { name: dto.name }, timestamp: now });

    return { ...mapRow(rows[0]), lmefProfile };
  }

  async listPersonas(userId: string): Promise<Persona[]> {
    const { rows } = await pool.query(
      `SELECT * FROM personas WHERE user_id = $1 AND is_deleted = false ORDER BY created_at ASC`,
      [userId]
    );
    return rows.map(mapRow);
  }

  async getPersona(userId: string, personaId: string): Promise<PersonaWithProfile> {
    const persona = await this.assertOwnership(userId, personaId);

    let lmefProfile: LmefProfileSnapshot | null = null;
    if (persona.lmefProfileId) {
      const { rows } = await pool.query(`SELECT * FROM lmef_profiles WHERE id = $1`, [persona.lmefProfileId]);
      lmefProfile = rows[0] ? mapLmefSnapshot(rows[0]) : null;
    }

    return { ...persona, lmefProfile };
  }

  async updatePersona(userId: string, personaId: string, dto: UpdatePersonaDto): Promise<Persona> {
    await this.assertOwnership(userId, personaId);

    if (dto.name !== undefined) {
      if (dto.name.trim().length === 0 || dto.name.trim().length > 100) {
        throw new PersonaError(PersonaErrorCode.VALIDATION_ERROR, 'Persona name must be between 1 and 100 characters');
      }
      const { rows: dupes } = await pool.query(
        `SELECT id FROM personas WHERE user_id = $1 AND name = $2 AND is_deleted = false AND id != $3 LIMIT 1`,
        [userId, dto.name.trim(), personaId]
      );
      if (dupes.length > 0) {
        throw new PersonaError(PersonaErrorCode.DUPLICATE_NAME, `A persona named "${dto.name}" already exists`);
      }
    }

    const sets: string[] = ['updated_at = NOW()'];
    const vals: any[] = [];
    let idx = 1;

    if (dto.name !== undefined) { sets.push(`name = $${idx}`); vals.push(dto.name.trim()); idx++; }
    if (dto.description !== undefined) { sets.push(`description = $${idx}`); vals.push(dto.description); idx++; }
    if (dto.metadata !== undefined) { sets.push(`metadata = $${idx}`); vals.push(JSON.stringify(dto.metadata)); idx++; }

    vals.push(personaId);
    const { rows } = await pool.query(
      `UPDATE personas SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
      vals
    );

    await this.auditLog({ eventType: 'PERSONA_UPDATED', userId, personaId, metadata: { fields: Object.keys(dto) }, timestamp: new Date() });

    return mapRow(rows[0]);
  }

  async deletePersona(userId: string, personaId: string): Promise<void> {
    const persona = await this.assertOwnership(userId, personaId);

    await pool.query(
      `UPDATE personas SET is_deleted = true, is_active = false, updated_at = NOW() WHERE id = $1`,
      [personaId]
    );

    await this.auditLog({ eventType: 'PERSONA_DELETED', userId, personaId, metadata: { wasActive: persona.isActive }, timestamp: new Date() });
  }

  async switchPersona(userId: string, personaId: string): Promise<ActivePersonaContext> {
    const persona = await this.assertOwnership(userId, personaId);
    const now = new Date();

    // Deactivate all, activate target
    await pool.query(
      `UPDATE personas SET is_active = false, updated_at = $1 WHERE user_id = $2 AND is_deleted = false AND id != $3`,
      [now, userId, personaId]
    );
    await pool.query(
      `UPDATE personas SET is_active = true, updated_at = $1 WHERE id = $2`,
      [now, personaId]
    );

    await this.auditLog({ eventType: 'PERSONA_SWITCHED', userId, personaId, metadata: { activatedAt: now.toISOString() }, timestamp: now });

    return {
      personaId: persona.id,
      userId,
      lmefProfileId: persona.lmefProfileId,
      encryptionKeyId: persona.encryptionKeyId,
      activatedAt: now,
    };
  }

  async getActivePersona(userId: string): Promise<PersonaWithProfile | null> {
    const { rows } = await pool.query(
      `SELECT * FROM personas WHERE user_id = $1 AND is_active = true AND is_deleted = false LIMIT 1`,
      [userId]
    );
    if (rows.length === 0) return null;

    const persona = mapRow(rows[0]);
    let lmefProfile: LmefProfileSnapshot | null = null;
    if (persona.lmefProfileId) {
      const { rows: pRows } = await pool.query(`SELECT * FROM lmef_profiles WHERE id = $1`, [persona.lmefProfileId]);
      lmefProfile = pRows[0] ? mapLmefSnapshot(pRows[0]) : null;
    }

    return { ...persona, lmefProfile };
  }

  // -----------------------------------------------------------------------
  // Private helpers
  // -----------------------------------------------------------------------

  private async assertOwnership(userId: string, personaId: string): Promise<Persona> {
    const { rows } = await pool.query(`SELECT * FROM personas WHERE id = $1`, [personaId]);

    if (rows.length === 0 || rows[0].is_deleted) {
      throw new PersonaError(PersonaErrorCode.NOT_FOUND, `Persona ${personaId} not found`);
    }

    if (rows[0].user_id !== userId) {
      throw new PersonaError(PersonaErrorCode.FORBIDDEN, 'You do not have permission to access this persona');
    }

    return mapRow(rows[0]);
  }

  private async auditLog(entry: AuditEntry): Promise<void> {
    try {
      await pool.query(
        `INSERT INTO isolation_audit_log (id, event_type, user_id, persona_id, metadata, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuidv4(), entry.eventType, entry.userId, entry.personaId, JSON.stringify(entry.metadata ?? {}), entry.timestamp]
      );
    } catch (err) {
      console.error('[PersonaService] auditLog error:', err);
    }
  }
}

export const personaService = new PersonaService();
