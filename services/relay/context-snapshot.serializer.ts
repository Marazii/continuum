import crypto from 'crypto';
import { LMEFProfile } from '../../types/lmef.types';
import { Persona } from '../../types/persona.types';
import { RelayValidationError } from './relay.errors';

export interface ActiveSessionMetadata {
  conversation_turn_count: number | null;
  last_user_message_preview: string | null;
  active_tools: string[];
  session_tags: string[];
}

export interface RelayContextSnapshot {
  schema_version: '1.0';
  captured_at: string;
  source_model: string;
  persona_id: string | null;
  lmef_profile: LMEFProfile;
  active_session_metadata: ActiveSessionMetadata;
  checksum: string;
}

export class ContextSnapshotSerializer {
  static serialize(
    profile: LMEFProfile,
    sourceModel: string,
    persona: Persona | null,
    metadata: Partial<ActiveSessionMetadata>
  ): RelayContextSnapshot {
    const active_session_metadata: ActiveSessionMetadata = {
      conversation_turn_count: metadata.conversation_turn_count ?? null,
      last_user_message_preview: metadata.last_user_message_preview
        ? metadata.last_user_message_preview.slice(0, 200)
        : null,
      active_tools: metadata.active_tools ?? [],
      session_tags: metadata.session_tags ?? [],
    };

    const snapshotBody: Omit<RelayContextSnapshot, 'checksum'> = {
      schema_version: '1.0',
      captured_at: new Date().toISOString(),
      source_model: sourceModel,
      persona_id: persona ? persona.id : null,
      lmef_profile: profile,
      active_session_metadata,
    };

    const checksum = ContextSnapshotSerializer.computeChecksum(snapshotBody);

    return {
      ...snapshotBody,
      checksum,
    };
  }

  static computeChecksum(snapshot: Omit<RelayContextSnapshot, 'checksum'>): string {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify(snapshot))
      .digest('hex');
  }

  static validate(snapshot: RelayContextSnapshot): void {
    const { checksum, ...body } = snapshot;
    const recomputed = ContextSnapshotSerializer.computeChecksum(body);
    if (recomputed !== checksum) {
      throw new RelayValidationError('Snapshot checksum mismatch');
    }
  }
}