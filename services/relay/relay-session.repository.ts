import { db } from '../../db/index';
import { relay_sessions } from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export type RelaySessionRow = typeof relay_sessions.$inferSelect;
export type NewRelaySession = typeof relay_sessions.$inferInsert;

export class RelaySessionRepository {
  async create(data: NewRelaySession): Promise<RelaySessionRow> {
    const [row] = await db
      .insert(relay_sessions)
      .values(data)
      .returning();
    return row;
  }

  async findById(id: string): Promise<RelaySessionRow | undefined> {
    const [row] = await db
      .select()
      .from(relay_sessions)
      .where(eq(relay_sessions.id, id))
      .limit(1);
    return row;
  }

  async findByUserId(userId: string, limit: number = 20): Promise<RelaySessionRow[]> {
    return db
      .select()
      .from(relay_sessions)
      .where(eq(relay_sessions.user_id, userId))
      .orderBy(desc(relay_sessions.started_at))
      .limit(limit);
  }

  async updateStatus(
    id: string,
    status: RelaySessionRow['status'],
    extra?: Partial<
      Pick<
        RelaySessionRow,
        | 'error_message'
        | 'completed_at'
        | 'duration_ms'
        | 'context_snapshot'
        | 'snapshot_hash'
      >
    >
  ): Promise<void> {
    await db
      .update(relay_sessions)
      .set({
        status,
        ...(extra ?? {}),
      })
      .where(eq(relay_sessions.id, id));
  }
}