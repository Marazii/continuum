import { db } from './db';
import type { Referral, ReferralStats } from './types/referrals';

const REFERRAL_CREDIT_CENTS = 500; // $5.00 in cents
const REFERRAL_BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

/**
 * Generate a unique 12-character alphanumeric referral code.
 */
export function generateReferralCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 12; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Ensure the user has a referral_code stored on their user record.
 * If they don't have one yet, generate a unique one and persist it.
 * Returns the referral code string.
 */
export async function ensureReferralCode(userId: string): Promise<string> {
  // First, check if the user already has a referral code
  const existing = await db.query<{ referral_code: string | null }>(
    `SELECT referral_code FROM users WHERE id = $1`,
    [userId]
  );

  if (!existing.rows.length) {
    throw new Error(`User not found: ${userId}`);
  }

  if (existing.rows[0].referral_code) {
    return existing.rows[0].referral_code;
  }

  // Generate a unique code — retry on collision
  let code: string;
  let attempts = 0;
  const maxAttempts = 10;

  while (true) {
    if (attempts >= maxAttempts) {
      throw new Error('Failed to generate a unique referral code after multiple attempts');
    }

    code = generateReferralCode();
    attempts++;

    try {
      const result = await db.query<{ referral_code: string }>(
        `UPDATE users SET referral_code = $1 WHERE id = $2 AND referral_code IS NULL RETURNING referral_code`,
        [code, userId]
      );

      if (result.rows.length > 0) {
        return result.rows[0].referral_code;
      }

      // Another concurrent request may have already set it — fetch and return
      const refetch = await db.query<{ referral_code: string | null }>(
        `SELECT referral_code FROM users WHERE id = $1`,
        [userId]
      );

      if (refetch.rows[0]?.referral_code) {
        return refetch.rows[0].referral_code;
      }
    } catch (err: unknown) {
      // Unique constraint violation — another code already exists with this value; retry
      const pgError = err as { code?: string };
      if (pgError?.code === '23505') {
        continue;
      }
      throw err;
    }
  }
}

/**
 * Look up a referral row by its code.
 * Returns null if no referral with that code exists.
 */
export async function getReferralByCode(code: string): Promise<Referral | null> {
  const result = await db.query<Referral>(
    `SELECT
       id,
       referrer_id,
       referee_id,
       code,
       status,
       created_at,
       claimed_at,
       credited_at
     FROM referrals
     WHERE code = $1`,
    [code]
  );

  if (!result.rows.length) {
    return null;
  }

  return result.rows[0];
}

/**
 * Claim a referral on behalf of a referee (newly registered user).
 *
 * Rules:
 * - The referral code must exist.
 * - The referral must be in 'pending' status (not already claimed).
 * - The referee must not be the same person as the referrer.
 *
 * On success, updates the referral row and returns the updated Referral.
 */
export async function claimReferral(code: string, refereeId: string): Promise<Referral> {
  const referral = await getReferralByCode(code);

  if (!referral) {
    throw new Error(`Referral code not found: ${code}`);
  }

  if (referral.status !== 'pending') {
    throw new Error(`Referral code has already been ${referral.status}`);
  }

  if (referral.referrer_id === refereeId) {
    throw new Error('You cannot use your own referral code');
  }

  const result = await db.query<Referral>(
    `UPDATE referrals
     SET
       referee_id = $1,
       status = 'claimed',
       claimed_at = NOW()
     WHERE id = $2
       AND status = 'pending'
     RETURNING
       id,
       referrer_id,
       referee_id,
       code,
       status,
       created_at,
       claimed_at,
       credited_at`,
    [refereeId, referral.id]
  );

  if (!result.rows.length) {
    throw new Error('Referral could not be claimed — it may have already been claimed by another user');
  }

  return result.rows[0];
}

/**
 * Credit both the referrer and referee REFERRAL_CREDIT_CENTS each.
 *
 * This function:
 * 1. Fetches the referral and validates it is in 'claimed' status.
 * 2. Inserts credit rows for referrer and referee.
 * 3. Updates users.credit_balance_cents for both parties.
 * 4. Updates the referral status to 'credited' and sets credited_at.
 *
 * All operations are wrapped in a database transaction.
 */
export async function creditReferralParties(referralId: string): Promise<void> {
  const client = await db.connect();

  try {
    await client.query('BEGIN');

    // Fetch the referral inside the transaction
    const referralResult = await client.query<Referral>(
      `SELECT
         id,
         referrer_id,
         referee_id,
         code,
         status,
         created_at,
         claimed_at,
         credited_at
       FROM referrals
       WHERE id = $1
       FOR UPDATE`,
      [referralId]
    );

    if (!referralResult.rows.length) {
      throw new Error(`Referral not found: ${referralId}`);
    }

    const referral = referralResult.rows[0];

    if (referral.status === 'credited') {
      // Already credited — idempotent, just commit and return
      await client.query('COMMIT');
      return;
    }

    if (referral.status !== 'claimed') {
      throw new Error(
        `Referral must be in 'claimed' status to credit parties, but status is '${referral.status}'`
      );
    }

    if (!referral.referee_id) {
      throw new Error('Referral has no referee_id set — cannot credit parties');
    }

    const referrerId = referral.referrer_id;
    const refereeId = referral.referee_id;

    // Insert credit for referrer
    await client.query(
      `INSERT INTO credits (user_id, amount_cents, reason, referral_id)
       VALUES ($1, $2, $3, $4)`,
      [
        referrerId,
        REFERRAL_CREDIT_CENTS,
        'Referral bonus — friend signed up',
        referralId,
      ]
    );

    // Insert credit for referee
    await client.query(
      `INSERT INTO credits (user_id, amount_cents, reason, referral_id)
       VALUES ($1, $2, $3, $4)`,
      [
        refereeId,
        REFERRAL_CREDIT_CENTS,
        'Welcome bonus — signed up via referral',
        referralId,
      ]
    );

    // Update credit balance for referrer
    await client.query(
      `UPDATE users
       SET credit_balance_cents = credit_balance_cents + $1
       WHERE id = $2`,
      [REFERRAL_CREDIT_CENTS, referrerId]
    );

    // Update credit balance for referee
    await client.query(
      `UPDATE users
       SET credit_balance_cents = credit_balance_cents + $1
       WHERE id = $2`,
      [REFERRAL_CREDIT_CENTS, refereeId]
    );

    // Mark referral as credited
    await client.query(
      `UPDATE referrals
       SET status = 'credited', credited_at = NOW()
       WHERE id = $1`,
      [referralId]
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
 * Get referral statistics for a given user.
 *
 * Ensures the user has a referral code, then returns:
 * - referral_code
 * - referral_link (full URL)
 * - total_referrals (all referrals created by this user)
 * - credited_referrals (referrals where status = 'credited')
 * - credit_balance_cents (current balance on the user record)
 */
export async function getReferralStats(userId: string): Promise<ReferralStats> {
  // Ensure code exists
  const referralCode = await ensureReferralCode(userId);

  // Fetch aggregate stats in a single query
  const statsResult = await db.query<{
    total_referrals: string;
    credited_referrals: string;
  }>(
    `SELECT
       COUNT(*) AS total_referrals,
       COUNT(*) FILTER (WHERE status = 'credited') AS credited_referrals
     FROM referrals
     WHERE referrer_id = $1`,
    [userId]
  );

  const stats = statsResult.rows[0];

  // Fetch credit balance
  const balanceResult = await db.query<{ credit_balance_cents: number }>(
    `SELECT credit_balance_cents FROM users WHERE id = $1`,
    [userId]
  );

  if (!balanceResult.rows.length) {
    throw new Error(`User not found: ${userId}`);
  }

  const creditBalanceCents = balanceResult.rows[0].credit_balance_cents;

  return {
    referral_code: referralCode,
    referral_link: `${REFERRAL_BASE_URL}/signup?ref=${referralCode}`,
    total_referrals: parseInt(stats.total_referrals, 10),
    credited_referrals: parseInt(stats.credited_referrals, 10),
    credit_balance_cents: creditBalanceCents,
  };
}