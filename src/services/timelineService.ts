import { pool } from '../db';
import {
  TimelineEntry,
  TimelineEntryMetadata,
  ConsentStatus,
  TimelineAction,
  MigrationRow,
  EditLogRow,
  LmefConsent,
} from '../types/timeline';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function deterministicId(source: string, sourceId: string | number): string {
  return `${source}_${sourceId}`;
}

function resolveConsentStatus(
  eventTimestamp: string,
  consent: LmefConsent | null
): ConsentStatus {
  if (consent === null) {
    return 'unknown';
  }

  if (
    consent.withdrawn_at !== undefined &&
    consent.withdrawn_at !== null &&
    eventTimestamp >= consent.withdrawn_at
  ) {
    return 'withdrawn';
  }

  if (eventTimestamp >= consent.given_at) {
    return 'consented';
  }

  return 'pending';
}

function normalizeTimestamp(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  // If it's already an ISO string, return as-is; otherwise attempt conversion
  const d = new Date(value);
  return isNaN(d.getTime()) ? String(value) : d.toISOString();
}

// ---------------------------------------------------------------------------
// Sub-aggregators
// ---------------------------------------------------------------------------

function buildMigrationEntries(
  migrations: MigrationRow[],
  consent: LmefConsent | null
): TimelineEntry[] {
  const entries: TimelineEntry[] = [];

  for (const row of migrations) {
    const createdAt = normalizeTimestamp(row.created_at);
    const updatedAt = normalizeTimestamp(row.updated_at);
    const modelLabel = `${row.source_model} → ${row.target_model}`;

    // Always emit migration_started
    const startedMetadata: TimelineEntryMetadata = {
      source: 'migration_history',
      migration_id: row.id,
      source_model: row.source_model,
      target_model: row.target_model,
      status: row.status,
      persona_id: row.persona_id ?? null,
    };

    entries.push({
      id: deterministicId('migration', row.id),
      action: 'migration_started',
      model: modelLabel,
      element: null,
      timestamp: createdAt,
      consent_status: resolveConsentStatus(createdAt, consent),
      metadata: startedMetadata,
    });

    // Emit completion/failure entry only when status is terminal AND updated_at differs from created_at
    const isTerminal =
      row.status === 'completed' || row.status === 'failed';

    if (isTerminal && updatedAt !== createdAt) {
      const terminalAction: TimelineAction =
        row.status === 'completed' ? 'migration_completed' : 'migration_failed';

      const terminalMetadata: TimelineEntryMetadata = {
        source: 'migration_history',
        migration_id: row.id,
        source_model: row.source_model,
        target_model: row.target_model,
        status: row.status,
        persona_id: row.persona_id ?? null,
      };

      entries.push({
        id: deterministicId(`migration_${row.status}`, row.id),
        action: terminalAction,
        model: modelLabel,
        element: null,
        timestamp: updatedAt,
        consent_status: resolveConsentStatus(updatedAt, consent),
        metadata: terminalMetadata,
      });
    }
  }

  return entries;
}

function mapEditAction(action: string): TimelineAction {
  switch (action) {
    case 'edit':
      return 'context_edited';
    case 'delete':
      return 'context_deleted';
    case 'redact':
      return 'context_redacted';
    default:
      return 'context_edited';
  }
}

function buildEditEntries(
  edits: EditLogRow[],
  consentStatus: ConsentStatus
): TimelineEntry[] {
  return edits.map((edit, index) => {
    const timestamp = normalizeTimestamp(edit.timestamp);
    const timestampMs = new Date(timestamp).getTime();
    const element: string | null =
      edit.element_path != null && edit.element_path !== ''
        ? edit.element_path
        : edit.element_id != null && edit.element_id !== ''
        ? edit.element_id
        : null;

    const metadata: TimelineEntryMetadata = {
      source: 'user_edits_log',
      element_path: edit.element_path,
    };

    return {
      id: deterministicId(`edit_${index}`, timestampMs),
      action: mapEditAction(edit.action),
      model:
        edit.model_context != null && edit.model_context !== ''
          ? edit.model_context
          : 'unknown',
      element,
      timestamp,
      consent_status: consentStatus,
      metadata,
    };
  });
}

function buildConsentEntries(consent: LmefConsent | null): TimelineEntry[] {
  if (consent === null || consent.given_at == null || consent.given_at === '') {
    return [];
  }

  const timestamp = normalizeTimestamp(consent.given_at);

  const metadata: TimelineEntryMetadata = {
    source: 'consent',
  };

  return [
    {
      id: deterministicId('consent', 0),
      action: 'consent_given',
      model: 'system',
      element: null,
      timestamp,
      consent_status: 'consented',
      metadata,
    },
  ];
}

// ---------------------------------------------------------------------------
// Main aggregation
// ---------------------------------------------------------------------------

interface PrivacyBlock {
  user_edits_log?: EditLogRow[];
  consent?: LmefConsent;
}

export async function buildTimeline(userId: string): Promise<TimelineEntry[]> {
  // Query 1: migration_history
  const migrationsResult = await pool.query<MigrationRow>(
    `SELECT id, source_model, target_model, status, created_at, updated_at, persona_id
     FROM migration_history
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [userId]
  );

  const migrations: MigrationRow[] = migrationsResult.rows;

  // Query 2: LMEF profile privacy block
  const lmefResult = await pool.query<{ privacy_block: PrivacyBlock | null }>(
    `SELECT profile_data->'privacy' AS privacy_block
     FROM lmef_profiles
     WHERE user_id = $1
       AND is_active = true
     LIMIT 1`,
    [userId]
  );

  let edits: EditLogRow[] = [];
  let consent: LmefConsent | null = null;

  if (lmefResult.rows.length > 0 && lmefResult.rows[0].privacy_block !== null) {
    const privacyBlock = lmefResult.rows[0].privacy_block;
    if (privacyBlock != null) {
      if (Array.isArray(privacyBlock.user_edits_log)) {
        edits = privacyBlock.user_edits_log;
      }
      if (privacyBlock.consent != null) {
        consent = privacyBlock.consent;
      }
    }
  }

  // Resolve a single consent status for all edit entries (whole-user resolution)
  // We use the consent object directly; individual events still call resolveConsentStatus
  // For edit entries we pass a pre-resolved status based on "now" perspective (consented if consent exists)
  const editConsentStatus: ConsentStatus =
    consent !== null ? resolveConsentStatus(new Date().toISOString(), consent) : 'unknown';

  // Build sub-entry arrays
  const migrationEntries = buildMigrationEntries(migrations, consent);
  const editEntries = buildEditEntries(edits, editConsentStatus);
  const consentEntries = buildConsentEntries(consent);

  // Concatenate and sort by timestamp ASC (lexicographic sort works for ISO 8601)
  const allEntries: TimelineEntry[] = [
    ...migrationEntries,
    ...editEntries,
    ...consentEntries,
  ];

  allEntries.sort((a, b) => {
    if (a.timestamp < b.timestamp) return -1;
    if (a.timestamp > b.timestamp) return 1;
    return 0;
  });

  return allEntries;
}