import { EventEmitter } from 'events';
import { LMEFProfile } from '../../types/lmef.types';
import { PersonaService } from '../persona/persona.service';
import { ClaudeAdapter } from '../adapters/claude.adapter';
import { GeminiAdapter } from '../adapters/gemini.adapter';
import { MigrationOrchestrationService } from '../migration/migration-orchestration.service';
import {
  ContextSnapshotSerializer,
  RelayContextSnapshot,
  ActiveSessionMetadata,
} from './context-snapshot.serializer';
import { RelaySessionRepository, RelaySessionRow } from './relay-session.repository';
import {
  RelayNotFoundError,
  RelayTimeoutError,
  RelayUnsupportedModelError,
} from './relay.errors';

export type SupportedModel = 'claude' | 'gemini';

export interface HandoffRequest {
  userId: string;
  personaId?: string;
  sourceModel: SupportedModel;
  targetModel: SupportedModel;
  lmefProfile: LMEFProfile;
  sessionMetadata?: Partial<ActiveSessionMetadata>;
  targetSessionConfig?: Record<string, unknown>;
}

export interface HandoffResult {
  relaySessionId: string;
  status: 'completed' | 'failed';
  targetSessionHandle: string | null;
  snapshot: RelayContextSnapshot;
  durationMs: number;
  error?: string;
}

export type RelayEventType =
  | 'relay:started'
  | 'relay:snapshot_captured'
  | 'relay:injecting'
  | 'relay:completed'
  | 'relay:failed';

export interface RelayEvent {
  type: RelayEventType;
  relaySessionId: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}

const TOTAL_TIMEOUT_MS = 5000;
const INJECTION_TIMEOUT_MS = 4500;

function timeoutPromise<T>(ms: number, error: Error): Promise<T> {
  return new Promise<T>((_, reject) => {
    const timer = setTimeout(() => reject(error), ms);
    if (timer.unref) {
      timer.unref();
    }
  });
}

export class LiveRelayService extends EventEmitter {
  constructor(
    private readonly repo: RelaySessionRepository,
    private readonly personaService: PersonaService,
    private readonly claudeAdapter: ClaudeAdapter,
    private readonly geminiAdapter: GeminiAdapter,
    private readonly migrationService: MigrationOrchestrationService,
  ) {
    super();
  }

  /**
   * Execute a full mid-session handoff.
   * Emits RelayEvents at each stage.
   * Total duration MUST be < 5000ms or it sets status 'failed' with timeout error.
   *
   * Steps:
   *   1.  Create relay_session row (status='pending')
   *   2.  Emit 'relay:started'
   *   3.  Resolve persona if personaId provided
   *   4.  Serialize context snapshot; update row status='capturing', store snapshot + hash
   *   5.  Emit 'relay:snapshot_captured'
   *   6.  Select target adapter; update row status='injecting'
   *   7.  Emit 'relay:injecting'
   *   8.  Call adapter.inject(profile, sessionConfig); enforce 4500ms injection timeout via Promise.race
   *   9.  Update row: status='completed', completed_at=now(), duration_ms
   *   10. Emit 'relay:completed'
   *   11. On any error: update row status='failed', store error_message, emit 'relay:failed'
   */
  async executeHandoff(req: HandoffRequest): Promise<HandoffResult> {
    const startedAt = Date.now();

    // Wrap the entire pipeline in a total timeout race.
    // We need to track relaySessionId across the boundary so that if the total
    // timeout fires after the DB row has been created we can still update it.
    let relaySessionId: string | null = null;
    let capturedSnapshot: RelayContextSnapshot | null = null;

    const pipeline = async (): Promise<HandoffResult> => {
      // ─── Step 1: Create relay_session row (status='pending') ───────────────
      const sessionRow = await this.repo.create({
        user_id: req.userId,
        persona_id: req.personaId ?? null,
        source_model: req.sourceModel,
        target_model: req.targetModel,
        status: 'pending',
        started_at: new Date(),
      });

      relaySessionId = sessionRow.id;

      // ─── Step 2: Emit 'relay:started' ──────────────────────────────────────
      const startedEvent: RelayEvent = {
        type: 'relay:started',
        relaySessionId: relaySessionId,
        timestamp: new Date().toISOString(),
        payload: {
          sourceModel: req.sourceModel,
          targetModel: req.targetModel,
          userId: req.userId,
        },
      };
      this.emit('relay:started', startedEvent);

      try {
        // ─── Step 3: Resolve persona if personaId provided ───────────────────
        let persona = null;
        if (req.personaId) {
          try {
            persona = await this.personaService.getPersonaById(req.personaId);
          } catch {
            // Non-fatal: persona resolution failure should not abort the handoff.
            // We proceed with persona=null.
            persona = null;
          }
        }

        // ─── Step 4: Serialize context snapshot; update row to 'capturing' ───
        const snapshot = ContextSnapshotSerializer.serialize(
          req.lmefProfile,
          req.sourceModel,
          persona,
          req.sessionMetadata ?? {},
        );

        capturedSnapshot = snapshot;

        await this.repo.updateStatus(relaySessionId, 'capturing', {
          context_snapshot: snapshot as unknown as Record<string, unknown>,
          snapshot_hash: snapshot.checksum,
        });

        // ─── Step 5: Emit 'relay:snapshot_captured' ──────────────────────────
        const snapshotEvent: RelayEvent = {
          type: 'relay:snapshot_captured',
          relaySessionId: relaySessionId,
          timestamp: new Date().toISOString(),
          payload: {
            checksum: snapshot.checksum,
            capturedAt: snapshot.captured_at,
          },
        };
        this.emit('relay:snapshot_captured', snapshotEvent);

        // ─── Step 6: Select target adapter; update row to 'injecting' ────────
        const adapter = this.getAdapter(req.targetModel);

        await this.repo.updateStatus(relaySessionId, 'injecting');

        // ─── Step 7: Emit 'relay:injecting' ──────────────────────────────────
        const injectingEvent: RelayEvent = {
          type: 'relay:injecting',
          relaySessionId: relaySessionId,
          timestamp: new Date().toISOString(),
          payload: {
            targetModel: req.targetModel,
          },
        };
        this.emit('relay:injecting', injectingEvent);

        // ─── Step 8: Call adapter.inject(); enforce 4500ms injection timeout ─
        const sessionConfig = req.targetSessionConfig ?? {};
        const adapterCall = adapter.inject(req.lmefProfile, sessionConfig as any);
        const injectionTimeout = timeoutPromise<never>(
          INJECTION_TIMEOUT_MS,
          new RelayTimeoutError(`Injection timed out after ${INJECTION_TIMEOUT_MS}ms`),
        );

        const injectionResult = await Promise.race([adapterCall, injectionTimeout]);

        // ─── Step 9: Update row to 'completed' ───────────────────────────────
        const completedAt = new Date();
        const durationMs = Date.now() - startedAt;

        await this.repo.updateStatus(relaySessionId, 'completed', {
          completed_at: completedAt,
          duration_ms: durationMs,
        });

        // ─── Step 10: Emit 'relay:completed' ─────────────────────────────────
        const completedEvent: RelayEvent = {
          type: 'relay:completed',
          relaySessionId: relaySessionId,
          timestamp: completedAt.toISOString(),
          payload: {
            durationMs,
            targetSessionHandle: injectionResult?.sessionHandle ?? null,
          },
        };
        this.emit('relay:completed', completedEvent);

        return {
          relaySessionId: relaySessionId,
          status: 'completed',
          targetSessionHandle: injectionResult?.sessionHandle ?? null,
          snapshot,
          durationMs,
        };
      } catch (err) {
        // ─── Step 11: Handle errors — update DB to 'failed', emit relay:failed ─
        const durationMs = Date.now() - startedAt;
        const errorMessage = err instanceof Error ? err.message : String(err);

        try {
          await this.repo.updateStatus(relaySessionId!, 'failed', {
            error_message: errorMessage,
            completed_at: new Date(),
            duration_ms: durationMs,
          });
        } catch {
          // Best-effort DB update; ignore secondary failures.
        }

        const failedEvent: RelayEvent = {
          type: 'relay:failed',
          relaySessionId: relaySessionId!,
          timestamp: new Date().toISOString(),
          payload: {
            error: errorMessage,
            durationMs,
          },
        };
        this.emit('relay:failed', failedEvent);

        return {
          relaySessionId: relaySessionId!,
          status: 'failed',
          targetSessionHandle: null,
          snapshot: capturedSnapshot ?? this._emptySnapshot(req),
          durationMs,
          error: errorMessage,
        };
      }
    };

    // Race the full pipeline against the total timeout.
    const totalTimeout = timeoutPromise<HandoffResult>(
      TOTAL_TIMEOUT_MS,
      new RelayTimeoutError(`Relay handoff timed out after ${TOTAL_TIMEOUT_MS}ms`),
    );

    try {
      const result = await Promise.race([pipeline(), totalTimeout]);
      return result;
    } catch (err) {
      // The total timeout fired before the pipeline even created a session row,
      // or some truly unexpected rejection escaped the pipeline's own catch block.
      const durationMs = Date.now() - startedAt;
      const errorMessage = err instanceof Error ? err.message : String(err);

      // If we have a relaySessionId at this point, try to update the DB row.
      if (relaySessionId) {
        try {
          await this.repo.updateStatus(relaySessionId, 'failed', {
            error_message: errorMessage,
            completed_at: new Date(),
            duration_ms: durationMs,
          });
        } catch {
          // Best-effort; ignore.
        }

        const failedEvent: RelayEvent = {
          type: 'relay:failed',
          relaySessionId: relaySessionId,
          timestamp: new Date().toISOString(),
          payload: {
            error: errorMessage,
            durationMs,
          },
        };
        this.emit('relay:failed', failedEvent);
      }

      return {
        relaySessionId: relaySessionId ?? 'unknown',
        status: 'failed',
        targetSessionHandle: null,
        snapshot: capturedSnapshot ?? this._emptySnapshot(req),
        durationMs,
        error: errorMessage,
      };
    }
  }

  /**
   * Return adapter for given model string.
   * Throws RelayUnsupportedModelError for unknown models.
   */
  private getAdapter(model: SupportedModel): ClaudeAdapter | GeminiAdapter {
    switch (model) {
      case 'claude':
        return this.claudeAdapter;
      case 'gemini':
        return this.geminiAdapter;
      default: {
        // TypeScript exhaustiveness check — model is `never` here if all cases covered.
        const _exhaustive: never = model;
        throw new RelayUnsupportedModelError(String(_exhaustive));
      }
    }
  }

  /**
   * Retrieve a relay session by ID for the given user.
   * Throws RelayNotFoundError if not found or user mismatch.
   */
  async getRelaySession(relaySessionId: string, userId: string): Promise<RelaySessionRow> {
    const row = await this.repo.findById(relaySessionId);

    if (!row) {
      throw new RelayNotFoundError(relaySessionId);
    }

    if (row.user_id !== userId) {
      // Do not leak existence of the session to other users.
      throw new RelayNotFoundError(relaySessionId);
    }

    return row;
  }

  /**
   * List relay sessions for user, newest first, default limit 20.
   */
  async listRelaySessions(userId: string, limit = 20): Promise<RelaySessionRow[]> {
    return this.repo.findByUserId(userId, limit);
  }

  /**
   * Construct a minimal empty snapshot for use in failure results when no
   * real snapshot was captured yet.
   */
  private _emptySnapshot(req: HandoffRequest): RelayContextSnapshot {
    return ContextSnapshotSerializer.serialize(
      req.lmefProfile,
      req.sourceModel,
      null,
      req.sessionMetadata ?? {},
    );
  }
}