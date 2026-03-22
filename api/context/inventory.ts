import { Request, Response } from 'express';
import { Pool } from 'pg';
import { authenticateToken } from '../../middleware/auth';

// Database pool - reuse existing pattern
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

/**
 * GET /api/context/inventory
 * Returns all context elements for the authenticated user's profile.
 * Supports optional ?is_sensitive=true query param to filter only sensitive elements.
 *
 * Query params:
 *   - is_sensitive: boolean string ("true" | "false") — filter by sensitivity flag
 *   - profile_id: optional string — specific profile to query
 *   - limit: optional number — pagination limit (default 100)
 *   - offset: optional number — pagination offset (default 0)
 *   - dimension: optional string — filter by LMEF dimension
 */

interface InventoryQueryParams {
  is_sensitive?: string;
  profile_id?: string;
  limit?: string;
  offset?: string;
  dimension?: string;
}

interface InventoryItem {
  element_id: string;
  profile_id: string;
  element_path: string;
  element_value: string;
  dimension: string;
  is_sensitive: boolean;
  sensitivity_flags: Array<{
    category: string;
    confidence: number;
    reasoning: string;
    flagged_at: string;
  }>;
  created_at: string;
  updated_at: string;
}

interface InventoryResponse {
  items: InventoryItem[];
  total: number;
  limit: number;
  offset: number;
  filters_applied: {
    is_sensitive?: boolean;
    profile_id?: string;
    dimension?: string;
  };
}

export async function handleGetInventory(req: Request, res: Response): Promise<void> {
  try {
    // Extract authenticated user from request (set by JWT middleware)
    const authenticatedUser = (req as any).user;
    if (!authenticatedUser) {
      res.status(401).json({ error: 'Unauthorized: missing authentication' });
      return;
    }

    const userId: string = authenticatedUser.id || authenticatedUser.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized: invalid token payload' });
      return;
    }

    const queryParams = req.query as InventoryQueryParams;

    // Parse and validate query parameters
    const {
      is_sensitive: isSensitiveParam,
      profile_id: profileIdParam,
      limit: limitParam,
      offset: offsetParam,
      dimension: dimensionParam,
    } = queryParams;

    // Validate is_sensitive param if provided
    let isSensitiveFilter: boolean | undefined;
    if (isSensitiveParam !== undefined) {
      if (isSensitiveParam !== 'true' && isSensitiveParam !== 'false') {
        res.status(400).json({
          error: 'Invalid query parameter: is_sensitive must be "true" or "false"',
        });
        return;
      }
      isSensitiveFilter = isSensitiveParam === 'true';
    }

    // Parse pagination params
    const limit = Math.min(parseInt(limitParam || '100', 10), 500);
    const offset = parseInt(offsetParam || '0', 10);

    if (isNaN(limit) || limit < 1) {
      res.status(400).json({ error: 'Invalid query parameter: limit must be a positive integer' });
      return;
    }
    if (isNaN(offset) || offset < 0) {
      res.status(400).json({ error: 'Invalid query parameter: offset must be a non-negative integer' });
      return;
    }

    // Validate dimension param if provided
    const validDimensions = [
      'factual_profile',
      'reasoning_style',
      'communication_profile',
      'knowledge_graph',
      'emotional_fingerprint',
    ];
    if (dimensionParam && !validDimensions.includes(dimensionParam)) {
      res.status(400).json({
        error: `Invalid query parameter: dimension must be one of: ${validDimensions.join(', ')}`,
      });
      return;
    }

    // Build query dynamically based on filters
    const conditions: string[] = ['lp.user_id = $1'];
    const queryValues: unknown[] = [userId];
    let paramIndex = 2;

    // Filter by specific profile_id if provided
    if (profileIdParam) {
      conditions.push(`lp.id = $${paramIndex}`);
      queryValues.push(profileIdParam);
      paramIndex++;
    }

    // is_sensitive filter on sensitivity_scan_results JSONB column
    // We filter profiles that have at least one sensitive result when is_sensitive=true
    // Or profiles with no sensitive results when is_sensitive=false
    if (isSensitiveFilter !== undefined) {
      if (isSensitiveFilter) {
        // Filter for elements that are sensitive:
        // sensitivity_scan_results contains at least one entry with is_sensitive=true
        conditions.push(
          `EXISTS (
            SELECT 1
            FROM jsonb_array_elements(
              COALESCE(lp.sensitivity_scan_results, '[]'::jsonb)
            ) AS elem
            WHERE (elem->>'is_sensitive')::boolean = true
          )`
        );
      } else {
        // Filter for profiles with no sensitive elements
        conditions.push(
          `NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements(
              COALESCE(lp.sensitivity_scan_results, '[]'::jsonb)
            ) AS elem
            WHERE (elem->>'is_sensitive')::boolean = true
          )`
        );
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count query for total
    const countQuery = `
      SELECT COUNT(*) as total
      FROM lmef_profiles lp
      ${whereClause}
    `;

    const countResult = await pool.query(countQuery, queryValues);
    const total = parseInt(countResult.rows[0]?.total || '0', 10);

    // Main data query - fetch profile data with sensitivity results
    // We join and expand the sensitivity_scan_results JSONB array to get individual elements
    const dataQuery = `
      SELECT
        lp.id AS profile_id,
        lp.user_id,
        lp.created_at,
        lp.updated_at,
        lp.sensitivity_scanned_at,
        lp.sensitivity_scan_results,
        lp.factual_profile,
        lp.reasoning_style,
        lp.communication_profile,
        lp.knowledge_graph,
        lp.emotional_fingerprint
      FROM lmef_profiles lp
      ${whereClause}
      ORDER BY lp.updated_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    queryValues.push(limit, offset);

    const dataResult = await pool.query(dataQuery, queryValues);

    // Transform rows into inventory items
    const items: InventoryItem[] = [];

    for (const row of dataResult.rows) {
      const scanResults: Array<{
        element_id: string;
        element_path: string;
        element_value: string;
        is_sensitive: boolean;
        flags: Array<{
          category: string;
          confidence: number;
          reasoning: string;
          flagged_at: string;
        }>;
      }> = Array.isArray(row.sensitivity_scan_results) ? row.sensitivity_scan_results : [];

      if (scanResults.length > 0) {
        // Expand each element from the scan results
        for (const scanElement of scanResults) {
          // Apply is_sensitive filter at element level if specified
          if (isSensitiveFilter !== undefined && scanElement.is_sensitive !== isSensitiveFilter) {
            continue;
          }

          // Apply dimension filter if provided
          let elementDimension = 'unknown';
          const pathParts = (scanElement.element_path || '').split('.');
          if (pathParts.length > 0 && validDimensions.includes(pathParts[0])) {
            elementDimension = pathParts[0];
          }

          if (dimensionParam && elementDimension !== dimensionParam) {
            continue;
          }

          items.push({
            element_id: scanElement.element_id || `${row.profile_id}:${scanElement.element_path}`,
            profile_id: row.profile_id,
            element_path: scanElement.element_path || '',
            element_value: scanElement.element_value || '',
            dimension: elementDimension,
            is_sensitive: Boolean(scanElement.is_sensitive),
            sensitivity_flags: Array.isArray(scanElement.flags) ? scanElement.flags : [],
            created_at: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
            updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
          });
        }
      } else {
        // No scan results yet — expose raw profile dimensions as inventory items
        // Only include if is_sensitive filter is not requesting sensitive-only
        if (isSensitiveFilter === true) {
          // Skip — no sensitivity data means we can't confirm sensitivity
          continue;
        }

        const dimensions: Record<string, unknown> = {
          factual_profile: row.factual_profile,
          reasoning_style: row.reasoning_style,
          communication_profile: row.communication_profile,
          knowledge_graph: row.knowledge_graph,
          emotional_fingerprint: row.emotional_fingerprint,
        };

        for (const [dimensionName, dimensionData] of Object.entries(dimensions)) {
          if (!dimensionData) continue;

          // Apply dimension filter
          if (dimensionParam && dimensionName !== dimensionParam) {
            continue;
          }

          items.push({
            element_id: `${row.profile_id}:${dimensionName}`,
            profile_id: row.profile_id,
            element_path: dimensionName,
            element_value: typeof dimensionData === 'string' ? dimensionData : JSON.stringify(dimensionData),
            dimension: dimensionName,
            is_sensitive: false,
            sensitivity_flags: [],
            created_at: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
            updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
          });
        }
      }
    }

    const filtersApplied: InventoryResponse['filters_applied'] = {};
    if (isSensitiveFilter !== undefined) {
      filtersApplied.is_sensitive = isSensitiveFilter;
    }
    if (profileIdParam) {
      filtersApplied.profile_id = profileIdParam;
    }
    if (dimensionParam) {
      filtersApplied.dimension = dimensionParam;
    }

    const response: InventoryResponse = {
      items,
      total,
      limit,
      offset,
      filters_applied: filtersApplied,
    };

    res.status(200).json(response);
  } catch (error: unknown) {
    console.error('[GET /api/context/inventory] Error:', error);

    if (error instanceof Error) {
      // Check for database connection errors
      if (error.message.includes('connect') || error.message.includes('ECONNREFUSED')) {
        res.status(503).json({ error: 'Database connection unavailable' });
        return;
      }

      // Check for permission errors
      if (error.message.includes('permission') || error.message.includes('access')) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }
    }

    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Express route handler with auth middleware applied.
 * Usage in router:
 *   router.get('/context/inventory', authenticateToken, inventoryHandler);
 */
export const inventoryHandler = handleGetInventory;

/**
 * Default export for Next.js API route compatibility.
 * Wraps the handler with auth middleware.
 */
export default async function handler(req: Request, res: Response): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ error: `Method ${req.method} not allowed` });
    return;
  }

  // Apply auth middleware
  await new Promise<void>((resolve, reject) => {
    authenticateToken(req, res, (err?: unknown) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  }).catch(() => {
    // Auth middleware already sent response
    return;
  });

  // If response already sent by auth middleware, stop here
  if (res.headersSent) {
    return;
  }

  await handleGetInventory(req, res);
}