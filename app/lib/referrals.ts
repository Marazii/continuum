import crypto from 'crypto';
import { db } from './db';
import { Referral, ReferralWithLink } from '../types/referral';

/**
 * Generates a cryptographically random 10-character alphanumeric (base62) code.
 */
export function generateReferralCode(): string {
  const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(16);
  let result = '';
  for (let i = 0; i < bytes.length && result.length < 10; i++) {
    const value = bytes[i];
    // Only use values that map cleanly to avoid modulo bias
    if (value < 248) {
      result += BASE62[value % 62];
    }
  }
  // If we somehow didn't get 10 chars (extremely unlikely), pad with more random bytes
  while (result.length < 10) {
    const extra = crypto.randomBytes(4);
    for (let i = 0; i < extra.length && result.length < 10; i++) {
      const value = extra[i];
      if (value < 248) {
        result += BASE62[value % 62];
      }
    }
  }
  return result;
}

/**
 * Maps a database row (snake_case) to a Referral object (camelCase).
 */
function rowToReferral(row: Record<string, unknown>): Referral {
  return {
    id: row.id as string,
    referrerId: row.referrer_id as string,
    refereeId: (row.referee_id as string | null) ?? null,
    code: row.code as string,
    status: row.status as Referral['status'],
    referrerCredited: row.referrer_credited as boolean,
    refereeCredited: row.referee_credited as boolean,
    referrerCreditAmountCents: row.referrer_credit_amount_cents as number,
    refereeCreditAmountCents: row.referee_credit_amount_cents as number,
    createdAt: row.created_at instanceof Date
      ? (row.created_at as Date).toISOString()
      : (row.created_at as string),
    claimedAt: row.claimed_at
      ? (row.claimed_at instanceof Date
          ? (row.claimed_at as Date).toISOString()
          : (row.claimed_at as string))
      : null,
    creditedAt: row.credited_at
      ? (row.credited_at instanceof Date
          ? (row.credited_at as Date).toISOString()
          : (row.credited_at as string))
      : null,
  };
}

/**
 * Gets or creates the referral record for a user (one referral link per user).
 * Sets users.referral_code if not already set.
 */
export async function getOrCreateReferralForUser(
  userId: string,
  baseUrl: string
): Promise<ReferralWithLink> {
  // Step 1: Check if the user already has a referral_code
  const userResult = await db.query<{ referral_code: string | null }>(
    'SELECT referral_code FROM users WHERE id = $1',
    [userId]
  );

  if (userResult.rows.length === 0) {
    throw new Error(`User not found: ${userId}`);
  }

  const existingCode = userResult.rows[0].referral_code;

  if (existingCode) {
    // Step 2a: User already has a code — look up the referral row
    const referralResult = await db.query<Record<string, unknown>>(
      'SELECT * FROM referrals WHERE code = $1 AND referrer_id = $2',
      [existingCode, userId]
    );

    if (referralResult.rows.length > 0) {
      const referral = rowToReferral(referralResult.rows[0]);
      return {
        ...referral,
        referralLink: `${baseUrl}/signup?ref=${existingCode}`,
      };
    }

    // Edge case: code exists on user but no referral row — recreate the row
    const insertResult = await db.query<Record<string, unknown>>(
      `INSERT INTO referrals (referrer_id, code, status, referrer_credited, referee_credited)
       VALUES ($1, $2, 'pending', FALSE, FALSE)
       RETURNING *`,
      [userId, existingCode]
    );
    const referral = rowToReferral(insertResult.rows[0]);
    return {
      ...referral,
      referralLink: `${baseUrl}/signup?ref=${existingCode}`,
    };
  }

  // Step 2b: No code yet — generate a unique one
  let newCode: string;
  let attempts = 0;
  const maxAttempts = 10;

  while (true) {
    newCode = generateReferralCode();
    attempts++;

    // Check for collision
    const collision = await db.query<{ id: string }>(
      'SELECT id FROM referrals WHERE code = $1',
      [newCode]
    );

    if (collision.rows.length === 0) {
      break;
    }

    if (attempts >= maxAttempts) {
      throw new Error('Failed to generate a unique referral code after multiple attempts');
    }
  }

  // Step 3: Insert referral row and update user in a transaction
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const insertResult = await client.query<Record<string, unknown>>(
      `INSERT INTO referrals (referrer_id, code, status, referrer_credited, referee_credited)
       VALUES ($1, $2, 'pending', FALSE, FALSE)
       RETURNING *`,
      [userId, newCode]
    );

    await client.query(
      'UPDATE users SET referral_code = $1 WHERE id = $2',
      [newCode, userId]
    );

    await client.query('COMMIT');

    const referral = rowToReferral(insertResult.rows[0]);
    return {
      ...referral,
      referralLink: `${baseUrl}/signup?ref=${newCode}`,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Looks up a referral by code. Returns null if not found.
 */
export async function getReferralByCode(code: string): Promise<Referral | null> {
  const result = await db.query<Record<string, unknown>>(
    'SELECT * FROM referrals WHERE code = $1',
    [code]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return rowToReferral(result.rows[0]);
}

/**
 * Claims a referral: sets referee_id, status='claimed', claimed_at=NOW().
 * Returns an error string if already claimed or referrer === referee.
 */
export async function claimReferral(
  code: string,
  refereeId: string
): Promise<{ success: boolean; error?: string; referral?: Referral }> {
  // Step 1: Look up the referral
  const referral = await getReferralByCode(code);

  if (!referral) {
    return { success: false, error: 'Invalid referral code' };
  }

  // Step 2: Check status
  if (referral.status !== 'pending') {
    return { success: false, error: 'Referral already claimed' };
  }

  // Step 3: Prevent self-referral
  if (referral.referrerId === refereeId) {
    return { success: false, error: 'Cannot use your own referral code' };
  }

  // Step 4: Claim the referral
  const result = await db.query<Record<string, unknown>>(
    `UPDATE referrals
     SET referee_id = $1,
         status = 'claimed',
         claimed_at = NOW()
     WHERE code = $2
       AND status = 'pending'
     RETURNING *`,
    [refereeId, code]
  );

  if (result.rows.length === 0) {
    // Race condition: another request claimed it first
    return { success: false, error: 'Referral already claimed' };
  }

  const updatedReferral = rowToReferral(result.rows[0]);
  return { success: true, referral: updatedReferral };
}

/**
 * Credits both parties after referee completes their first paid action.
 * Sets referrer_credited=true, referee_credited=true, status='credited', credited_at=NOW().
 * Increments users.referral_credits_cents for both parties.
 */
export async function creditReferral(referralId: string): Promise<void> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    // Fetch the referral
    const referralResult = await client.query<Record<string, unknown>>(
      'SELECT * FROM referrals WHERE id = $1 FOR UPDATE',
      [referralId]
    );

    if (referralResult.rows.length === 0) {
      throw new Error(`Referral not found: ${referralId}`);
    }

    const referral = rowToReferral(referralResult.rows[0]);

    if (referral.status === 'credited') {
      // Already credited — idempotent, no-op
      await client.query('ROLLBACK');
      return;
    }

    if (referral.status !== 'claimed') {
      throw new Error(
        `Cannot credit referral ${referralId} in status '${referral.status}' — must be 'claimed'`
      );
    }

    if (!referral.refereeId) {
      throw new Error(`Referral ${referralId} has no referee — cannot credit`);
    }

    // Mark the referral as credited
    await client.query(
      `UPDATE referrals
       SET referrer_credited = TRUE,
           referee_credited = TRUE,
           status = 'credited',
           credited_at = NOW()
       WHERE id = $1`,
      [referralId]
    );

    // Credit the referrer
    await client.query(
      `UPDATE users
       SET referral_credits_cents = referral_credits_cents + $1
       WHERE id = $2`,
      [referral.referrerCreditAmountCents, referral.referrerId]
    );

    // Credit the referee
    await client.query(
      `UPDATE users
       SET referral_credits_cents = referral_credits_cents + $1
       WHERE id = $2`,
      [referral.refereeCreditAmountCents, referral.refereeId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Returns all referrals where referrer_id = userId.
 */
export async function getReferralsByUser(userId: string): Promise<Referral[]> {
  const result = await db.query<Record<string, unknown>>(
    `SELECT * FROM referrals
     WHERE referrer_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );

  return result.rows.map(rowToReferral);
}

/**
 * Returns referral stats for a user:
 * { totalReferrals, credited, totalEarnedCents }
 */
export async function getReferralStats(
  userId: string
): Promise<{ totalReferrals: number; credited: number; totalEarnedCents: number }> {
  const result = await db.query<{
    total_referrals: string;
    credited_count: string;
    total_earned_cents: string;
  }>(
    `SELECT
       COUNT(*) AS total_referrals,
       COUNT(*) FILTER (WHERE status = 'credited') AS credited_count,
       COALESCE(SUM(referrer_credit_amount_cents) FILTER (WHERE status = 'credited'), 0) AS total_earned_cents
     FROM referrals
     WHERE referrer_id = $1`,
    [userId]
  );

  const row = result.rows[0];

  return {
    totalReferrals: parseInt(row.total_referrals, 10),
    credited: parseInt(row.credited_count, 10),
    totalEarnedCents: parseInt(row.total_earned_cents, 10),
  };
}