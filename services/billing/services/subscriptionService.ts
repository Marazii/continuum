import { Pool } from 'pg';
import { Subscription, SubscriptionTier, SubscriptionStatus } from '../types/billing';

// Row shape returned from DB (snake_case)
interface SubscriptionRow {
  id: string;
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  current_period_start: Date | null;
  current_period_end: Date | null;
  cancel_at_period_end: boolean;
  seat_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface UpsertSubscriptionParams {
  userId: string;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  stripePriceId?: string | null;
  tier?: SubscriptionTier;
  status?: SubscriptionStatus;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  cancelAtPeriodEnd?: boolean;
  seatCount?: number;
}

// Lazy-initialized pool — resolves the actual db client path at runtime
let _pool: Pool | null = null;

function getPool(): Pool {
  if (_pool) return _pool;

  // Try to load from known locations in the project
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const dbModule = require('../../../src/db');
    if (dbModule.pool) { _pool = dbModule.pool; return _pool!; }
    if (dbModule.db?.pool) { _pool = dbModule.db.pool; return _pool!; }
    if (dbModule instanceof Pool) { _pool = dbModule; return _pool!; }
  } catch (_) { /* not found at src/db */ }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const dbModule = require('../../db');
    if (dbModule.pool) { _pool = dbModule.pool; return _pool!; }
    if (dbModule.db?.pool) { _pool = dbModule.db.pool; return _pool!; }
    if (dbModule instanceof Pool) { _pool = dbModule; return _pool!; }
  } catch (_) { /* not found at services/db */ }

  // Fall back to creating our own pool from env
  _pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });

  return _pool;
}

async function query<T extends object = object>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const pool = getPool();
  const result = await pool.query<T>(text, params);
  return result.rows;
}

function rowToSubscription(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    userId: row.user_id,
    stripeCustomerId: row.stripe_customer_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    stripePriceId: row.stripe_price_id,
    tier: row.tier,
    status: row.status,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: row.cancel_at_period_end,
    seatCount: row.seat_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ─── Read operations ──────────────────────────────────────────────────────────

export async function getSubscriptionByUserId(
  userId: string
): Promise<Subscription | null> {
  const rows = await query<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE user_id = $1 LIMIT 1',
    [userId]
  );
  return rows[0] ? rowToSubscription(rows[0]) : null;
}

export async function getSubscriptionByStripeCustomerId(
  customerId: string
): Promise<Subscription | null> {
  const rows = await query<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE stripe_customer_id = $1 LIMIT 1',
    [customerId]
  );
  return rows[0] ? rowToSubscription(rows[0]) : null;
}

export async function getSubscriptionByStripeSubscriptionId(
  stripeSubscriptionId: string
): Promise<Subscription | null> {
  const rows = await query<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE stripe_subscription_id = $1 LIMIT 1',
    [stripeSubscriptionId]
  );
  return rows[0] ? rowToSubscription(rows[0]) : null;
}

// ─── Write operations ─────────────────────────────────────────────────────────

/**
 * Creates a free subscription for a new user, or returns the existing one.
 * Uses INSERT ... ON CONFLICT DO NOTHING so it is safe to call on every login.
 */
export async function upsertFreeSubscription(userId: string): Promise<Subscription> {
  const rows = await query<SubscriptionRow>(
    `INSERT INTO subscriptions (user_id, tier, status)
     VALUES ($1, 'free', 'active')
     ON CONFLICT (user_id) DO UPDATE
       SET updated_at = NOW()
     RETURNING *`,
    [userId]
  );

  if (!rows[0]) {
    throw new Error(`Failed to upsert free subscription for user ${userId}`);
  }

  return rowToSubscription(rows[0]);
}

/**
 * Full upsert used by webhook handlers and checkout-completion logic.
 * Only updates columns that are explicitly provided (not undefined).
 */
export async function upsertSubscription(
  params: UpsertSubscriptionParams
): Promise<Subscription> {
  const {
    userId,
    stripeCustomerId,
    stripeSubscriptionId,
    stripePriceId,
    tier,
    status,
    currentPeriodStart,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    seatCount,
  } = params;

  // Build SET clause dynamically so we only touch the fields that were provided
  const setClauses: string[] = [];
  const values: unknown[] = [userId]; // $1 is always userId
  let idx = 2;

  function addField(column: string, value: unknown): void {
    if (value !== undefined) {
      setClauses.push(`${column} = $${idx}`);
      values.push(value);
      idx++;
    }
  }

  addField('stripe_customer_id', stripeCustomerId);
  addField('stripe_subscription_id', stripeSubscriptionId);
  addField('stripe_price_id', stripePriceId);
  addField('tier', tier);
  addField('status', status);
  addField('current_period_start', currentPeriodStart);
  addField('current_period_end', currentPeriodEnd);
  addField('cancel_at_period_end', cancelAtPeriodEnd);
  addField('seat_count', seatCount);

  if (setClauses.length === 0) {
    // Nothing to update — just fetch and return
    const existing = await getSubscriptionByUserId(userId);
    if (existing) return existing;
    // If no record exists yet, create a free one
    return upsertFreeSubscription(userId);
  }

  const setClause = setClauses.join(', ');

  const rows = await query<SubscriptionRow>(
    `INSERT INTO subscriptions (
       user_id,
       stripe_customer_id,
       stripe_subscription_id,
       stripe_price_id,
       tier,
       status,
       current_period_start,
       current_period_end,
       cancel_at_period_end,
       seat_count
     ) VALUES (
       $1,
       ${stripeCustomerId !== undefined ? `$${values.indexOf(stripeCustomerId) + 1}` : 'NULL'},
       ${stripeSubscriptionId !== undefined ? `$${values.indexOf(stripeSubscriptionId) + 1}` : 'NULL'},
       ${stripePriceId !== undefined ? `$${values.indexOf(stripePriceId) + 1}` : 'NULL'},
       ${tier !== undefined ? `$${values.indexOf(tier) + 1}` : "'free'"},
       ${status !== undefined ? `$${values.indexOf(status) + 1}` : "'active'"},
       ${currentPeriodStart !== undefined ? `$${values.indexOf(currentPeriodStart) + 1}` : 'NULL'},
       ${currentPeriodEnd !== undefined ? `$${values.indexOf(currentPeriodEnd) + 1}` : 'NULL'},
       ${cancelAtPeriodEnd !== undefined ? `$${values.indexOf(cancelAtPeriodEnd) + 1}` : 'FALSE'},
       ${seatCount !== undefined ? `$${values.indexOf(seatCount) + 1}` : '1'}
     )
     ON CONFLICT (user_id) DO UPDATE
       SET ${setClause}, updated_at = NOW()
     RETURNING *`,
    values
  );

  if (!rows[0]) {
    throw new Error(`Failed to upsert subscription for user ${userId}`);
  }

  return rowToSubscription(rows[0]);
}

/**
 * Simpler, safer upsert that avoids dynamic INSERT column list by doing
 * an explicit two-step: insert-or-ignore, then update.
 * Prefer this over upsertSubscription when you have the full set of fields.
 */
export async function upsertSubscriptionSafe(
  params: UpsertSubscriptionParams
): Promise<Subscription> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Ensure a row exists for this user
    await client.query(
      `INSERT INTO subscriptions (user_id, tier, status)
       VALUES ($1, 'free', 'active')
       ON CONFLICT (user_id) DO NOTHING`,
      [params.userId]
    );

    // Build UPDATE
    const setClauses: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    function addField(column: string, value: unknown): void {
      if (value !== undefined) {
        setClauses.push(`${column} = $${idx}`);
        values.push(value);
        idx++;
      }
    }

    addField('stripe_customer_id', params.stripeCustomerId);
    addField('stripe_subscription_id', params.stripeSubscriptionId);
    addField('stripe_price_id', params.stripePriceId);
    addField('tier', params.tier);
    addField('status', params.status);
    addField('current_period_start', params.currentPeriodStart);
    addField('current_period_end', params.currentPeriodEnd);
    addField('cancel_at_period_end', params.cancelAtPeriodEnd);
    addField('seat_count', params.seatCount);

    let row: SubscriptionRow;

    if (setClauses.length > 0) {
      values.push(params.userId); // for the WHERE clause
      const result = await client.query<SubscriptionRow>(
        `UPDATE subscriptions
         SET ${setClauses.join(', ')}, updated_at = NOW()
         WHERE user_id = $${idx}
         RETURNING *`,
        values
      );
      row = result.rows[0];
    } else {
      const result = await client.query<SubscriptionRow>(
        'SELECT * FROM subscriptions WHERE user_id = $1 LIMIT 1',
        [params.userId]
      );
      row = result.rows[0];
    }

    await client.query('COMMIT');

    if (!row) {
      throw new Error(`Subscription row missing after upsert for user ${params.userId}`);
    }

    return rowToSubscription(row);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Update only the Stripe customer ID for a given user.
 * Used when a Stripe Customer object is created during checkout.
 */
export async function setStripeCustomerId(
  userId: string,
  stripeCustomerId: string
): Promise<Subscription> {
  const rows = await query<SubscriptionRow>(
    `UPDATE subscriptions
     SET stripe_customer_id = $2, updated_at = NOW()
     WHERE user_id = $1
     RETURNING *`,
    [userId, stripeCustomerId]
  );

  if (!rows[0]) {
    throw new Error(
      `No subscription found for user ${userId} when setting Stripe customer ID`
    );
  }

  return rowToSubscription(rows[0]);
}

/**
 * Update subscription tier, status, and Stripe fields after a successful payment.
 * This is the primary function called by the checkout.session.completed webhook.
 */
export async function activateSubscription(params: {
  userId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  stripePriceId: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  seatCount?: number;
}): Promise<Subscription> {
  const rows = await query<SubscriptionRow>(
    `UPDATE subscriptions
     SET stripe_customer_id      = $2,
         stripe_subscription_id  = $3,
         stripe_price_id         = $4,
         tier                    = $5,
         status                  = $6,
         current_period_start    = $7,
         current_period_end      = $8,
         cancel_at_period_end    = FALSE,
         seat_count              = $9,
         updated_at              = NOW()
     WHERE user_id = $1
     RETURNING *`,
    [
      params.userId,
      params.stripeCustomerId,
      params.stripeSubscriptionId,
      params.stripePriceId,
      params.tier,
      params.status,
      params.currentPeriodStart,
      params.currentPeriodEnd,
      params.seatCount ?? 1,
    ]
  );

  if (!rows[0]) {
    throw new Error(
      `No subscription found for user ${params.userId} when activating subscription`
    );
  }

  return rowToSubscription(rows[0]);
}

/**
 * Update subscription status and period dates from a Stripe subscription object.
 * Used by invoice.paid, customer.subscription.updated, etc.
 */
export async function updateSubscriptionStatus(params: {
  stripeSubscriptionId: string;
  status: SubscriptionStatus;
  currentPeriodStart?: Date;
  currentPeriodEnd?: Date;
  cancelAtPeriodEnd?: boolean;
  tier?: SubscriptionTier;
  stripePriceId?: string;
  seatCount?: number;
}): Promise<Subscription | null> {
  const setClauses: string[] = ['status = $2', 'updated_at = NOW()'];
  const values: unknown[] = [params.stripeSubscriptionId, params.status];
  let idx = 3;

  function addField(column: string, value: unknown): void {
    if (value !== undefined) {
      setClauses.push(`${column} = $${idx}`);
      values.push(value);
      idx++;
    }
  }

  addField('current_period_start', params.currentPeriodStart);
  addField('current_period_end', params.currentPeriodEnd);
  addField('cancel_at_period_end', params.cancelAtPeriodEnd);
  addField('tier', params.tier);
  addField('stripe_price_id', params.stripePriceId);
  addField('seat_count', params.seatCount);

  const rows = await query<SubscriptionRow>(
    `UPDATE subscriptions
     SET ${setClauses.join(', ')}
     WHERE stripe_subscription_id = $1
     RETURNING *`,
    values
  );

  return rows[0] ? rowToSubscription(rows[0]) : null;
}

/**
 * Cancel a subscription — sets status to 'canceled' and clears Stripe subscription fields.
 * Called when customer.subscription.deleted webhook fires.
 */
export async function cancelSubscription(
  stripeSubscriptionId: string
): Promise<Subscription | null> {
  const rows = await query<SubscriptionRow>(
    `UPDATE subscriptions
     SET status                  = 'canceled',
         tier                    = 'free',
         stripe_subscription_id  = NULL,
         stripe_price_id         = NULL,
         current_period_start    = NULL,
         current_period_end      = NULL,
         cancel_at_period_end    = FALSE,
         seat_count              = 1,
         updated_at              = NOW()
     WHERE stripe_subscription_id = $1
     RETURNING *`,
    [stripeSubscriptionId]
  );

  return rows[0] ? rowToSubscription(rows[0]) : null;
}

/**
 * Downgrade a subscription to free tier.
 * Useful for subscription expiry / payment failure grace period exceeded.
 */
export async function downgradeToFree(userId: string): Promise<Subscription> {
  const rows = await query<SubscriptionRow>(
    `UPDATE subscriptions
     SET tier                    = 'free',
         status                  = 'active',
         stripe_subscription_id  = NULL,
         stripe_price_id         = NULL,
         current_period_start    = NULL,
         current_period_end      = NULL,
         cancel_at_period_end    = FALSE,
         seat_count              = 1,
         updated_at              = NOW()
     WHERE user_id = $1
     RETURNING *`,
    [userId]
  );

  if (!rows[0]) {
    throw new Error(`No subscription found for user ${userId} when downgrading to free`);
  }

  return rowToSubscription(rows[0]);
}

/**
 * Ensure a user has a subscription row, creating a free one if not present.
 * Safe to call on every authenticated request if desired.
 */
export async function ensureSubscriptionExists(userId: string): Promise<Subscription> {
  const existing = await getSubscriptionByUserId(userId);
  if (existing) return existing;
  return upsertFreeSubscription(userId);
}