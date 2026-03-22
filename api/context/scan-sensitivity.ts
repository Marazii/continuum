import { Request, Response } from 'express';
import { verifyToken } from '../../middleware/auth';
import { getProfileById } from '../../services/lmef/profile-crud';
import { classifyProfile, persistScanResults } from '../../services/sensitivity/sensitivity-classifier';
import { ScanSensitivityRequest, ScanSensitivityResponse } from '../../types/sensitivity';
import { pool } from '../../db/connection';

/**
 * POST /api/context/scan-sensitivity
 * Auth: required (JWT)
 * Body: ScanSensitivityRequest
 * Response: ScanSensitivityResponse
 *
 * 1. Validate JWT auth
 * 2. Validate body (profile_id required)
 * 3. Load LMEF profile from DB
 * 4. Check if already scanned (unless force_rescan=true)
 * 5. Run sensitivity classifier
 * 6. Persist results
 * 7. Return ScanSensitivityResponse
 */
export async function scanSensitivityHandler(req: Request, res: Response): Promise<void> {
  // Step 1: Validate JWT auth
  let userId: string;
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing or invalid Authorization header' });
      return;
    }
    const token = authHeader.slice(7);
    const decoded = verifyToken(token);
    if (!decoded || !decoded.userId) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    userId = decoded.userId;
  } catch (err) {
    res.status(401).json({ error: 'Authentication failed', details: (err as Error).message });
    return;
  }

  // Step 2: Validate request body
  const body = req.body as ScanSensitivityRequest;
  if (!body || !body.profile_id) {
    res.status(400).json({ error: 'profile_id is required' });
    return;
  }

  const { profile_id, force_rescan = false } = body;

  // Step 3: Load LMEF profile from DB
  let profile: Record<string, unknown>;
  try {
    const profileRecord = await getProfileById(profile_id);
    if (!profileRecord) {
      res.status(404).json({ error: `Profile not found: ${profile_id}` });
      return;
    }

    // Verify the profile belongs to the authenticated user
    if (profileRecord.user_id && profileRecord.user_id !== userId) {
      res.status(403).json({ error: 'Access denied: profile does not belong to authenticated user' });
      return;
    }

    profile = profileRecord as Record<string, unknown>;
  } catch (err) {
    console.error('[scanSensitivity] Failed to load profile:', err);
    res.status(500).json({ error: 'Failed to load profile', details: (err as Error).message });
    return;
  }

  // Step 4: Check if already scanned (skip if force_rescan is true)
  if (!force_rescan) {
    try {
      const existingResult = await getExistingScanResults(profile_id);
      if (existingResult) {
        res.status(200).json({
          ...existingResult,
          cached: true,
        });
        return;
      }
    } catch (err) {
      // Non-fatal: if we can't check existing results, proceed with fresh scan
      console.warn('[scanSensitivity] Could not check existing scan results, proceeding with fresh scan:', err);
    }
  }

  // Step 5: Run sensitivity classifier
  let scanResponse: ScanSensitivityResponse;
  try {
    // Extract the profile data dimensions for classification
    const profileData = extractProfileData(profile);
    scanResponse = await classifyProfile(profile_id, profileData);
  } catch (err) {
    console.error('[scanSensitivity] Classification failed:', err);
    res.status(500).json({ error: 'Sensitivity classification failed', details: (err as Error).message });
    return;
  }

  // Step 6: Persist results
  try {
    await persistScanResults(profile_id, scanResponse);
  } catch (err) {
    // Non-fatal: log but still return results to caller
    console.error('[scanSensitivity] Failed to persist scan results:', err);
  }

  // Step 7: Return response
  res.status(200).json(scanResponse);
}

/**
 * Check if a profile already has scan results stored in the DB.
 * Returns the existing ScanSensitivityResponse if found, null otherwise.
 */
async function getExistingScanResults(profileId: string): Promise<ScanSensitivityResponse | null> {
  try {
    const result = await pool.query<{
      sensitivity_scan_results: ScanSensitivityResponse | null;
      sensitivity_scanned_at: string | null;
    }>(
      `SELECT sensitivity_scan_results, sensitivity_scanned_at
       FROM lmef_profiles
       WHERE id = $1`,
      [profileId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    if (!row.sensitivity_scan_results || !row.sensitivity_scanned_at) {
      return null;
    }

    // Return the stored scan results
    return row.sensitivity_scan_results;
  } catch (err) {
    console.warn('[scanSensitivity] getExistingScanResults query failed:', err);
    return null;
  }
}

/**
 * Extract the classifiable profile data from the full profile record.
 * Pulls out the five LMEF dimensions plus any other relevant top-level fields.
 */
function extractProfileData(profile: Record<string, unknown>): Record<string, unknown> {
  const LMEF_DIMENSIONS = [
    'factual_profile',
    'reasoning_style',
    'communication_profile',
    'knowledge_graph',
    'emotional_fingerprint',
  ];

  const profileData: Record<string, unknown> = {};

  for (const dimension of LMEF_DIMENSIONS) {
    if (profile[dimension] !== undefined && profile[dimension] !== null) {
      profileData[dimension] = profile[dimension];
    }
  }

  // If profile has a nested 'profile_data' or 'data' field (common wrapper pattern)
  if (profile.profile_data && typeof profile.profile_data === 'object') {
    const nested = profile.profile_data as Record<string, unknown>;
    for (const dimension of LMEF_DIMENSIONS) {
      if (nested[dimension] !== undefined && nested[dimension] !== null) {
        profileData[dimension] = nested[dimension];
      }
    }
  }

  // Fallback: if no recognized dimensions found, use the whole profile
  // (excluding system fields)
  if (Object.keys(profileData).length === 0) {
    const systemFields = new Set(['id', 'user_id', 'created_at', 'updated_at', 'sensitivity_scan_results', 'sensitivity_scanned_at']);
    for (const [key, value] of Object.entries(profile)) {
      if (!systemFields.has(key) && value !== null && value !== undefined) {
        profileData[key] = value;
      }
    }
  }

  return profileData;
}

export default scanSensitivityHandler;