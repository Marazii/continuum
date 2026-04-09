/**
 * Synchronous extraction endpoint — bypasses Bull/Redis queue.
 *
 * POST /api/extract/sync
 *   - Accepts multipart file upload (field: "conversations", up to 10 files)
 *   - Auto-detects file format (ChatGPT or Claude export)
 *   - Parses all files, merges extracted signals into a single LMEF profile
 *   - Saves the profile to lmef_profiles table
 *   - Returns the profile immediately (no polling needed)
 */

import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import { Pool } from 'pg';
import { requireAuth } from '../middleware/auth.middleware';
import { deepMergeDimension } from '../services/deepMergeProfile';
import { UPLOAD_DIR } from '../services/extraction/upload-handler';
import { ChatGPTExportParser } from '../services/extraction/parsers/chatgpt-export.parser';
import { ClaudeExportParser } from '../services/extraction/parsers/claude-export.parser';
import type { ExtractedSignal, ExtractionResult } from '../services/extraction/parsers/chatgpt-export.types';

const router = Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
});

// Ensure upload dir exists
try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch {}

// Multi-file upload middleware (up to 10 JSON files)
const multiStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const hex = crypto.randomBytes(16).toString('hex');
    const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${hex}-${safeName}`);
  },
});
const multiUpload = multer({
  storage: multiStorage,
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.json' || ['application/json', 'text/plain', 'application/octet-stream'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type: ${file.originalname}`));
    }
  },
  limits: { fileSize: 100 * 1024 * 1024, files: 20 },
});
const multiUploadMiddleware = multiUpload.array('conversations', 20);

// ---------------------------------------------------------------------------
// Helper: convert flat extracted signals into LMEF profile JSONB columns
// ---------------------------------------------------------------------------

function signalsToProfile(signals: ExtractedSignal[]): Record<string, Record<string, unknown>> {
  const profile: Record<string, Record<string, unknown>> = {
    factual_profile: {},
    reasoning_style: {},
    communication_profile: {},
    knowledge_graph: {},
    emotional_fingerprint: {},
  };

  for (const signal of signals) {
    const dim = profile[signal.dimension];
    if (!dim) continue;

    // Use sub_dimension as the key. If multiple signals for same sub_dimension,
    // keep the one with highest confidence.
    const existing = dim[signal.sub_dimension];
    if (existing && typeof existing === 'object' && (existing as any)._confidence >= signal.confidence) {
      continue;
    }

    dim[signal.sub_dimension] = signal.value;
    // Store confidence as metadata (prefixed to avoid collision)
    dim[`${signal.sub_dimension}_confidence`] = signal.confidence;
  }

  // Clean up confidence metadata — flatten to just values for cleaner output
  for (const dimName of Object.keys(profile)) {
    const dim = profile[dimName];
    const cleanDim: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(dim)) {
      if (!key.endsWith('_confidence')) {
        cleanDim[key] = val;
      }
    }
    profile[dimName] = cleanDim;
  }

  return profile;
}

// ---------------------------------------------------------------------------
// Detect if a file is ChatGPT or Claude format
// ---------------------------------------------------------------------------

type FileFormat = 'chatgpt' | 'chatgpt-meta' | 'claude' | 'unknown';

function detectFormat(parsed: any, filename: string): FileFormat {
  const lowerName = filename.toLowerCase();

  // ChatGPT split conversation files: conversations-000.json, conversations-001.json, etc.
  if (/^conversations(-\d+)?\.json$/i.test(lowerName)) {
    if (Array.isArray(parsed) && parsed.length > 0) {
      if (parsed[0].mapping) return 'chatgpt';
      if (parsed[0].chat_messages) return 'claude';
    }
  }

  // ChatGPT metadata files — recognize by content shape so they don't get misclassified as Claude
  if (lowerName === 'user.json') {
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
        ('chatgpt_plus_user' in parsed || 'phone_number' in parsed || 'id' in parsed && String(parsed.id).startsWith('user-'))) {
      return 'chatgpt-meta';
    }
  }
  if (lowerName === 'user_settings.json' || lowerName === 'export_manifest.json') {
    return 'chatgpt-meta';
  }
  if (lowerName === 'message_feedback.json') {
    if (Array.isArray(parsed) && (parsed.length === 0 || parsed[0].rating)) return 'chatgpt-meta';
  }
  if (lowerName === 'shared_conversations.json' || lowerName === 'group_chats.json') {
    return 'chatgpt-meta';
  }

  // Claude-specific files: memories, projects, users (plural)
  if (lowerName.includes('memor') || lowerName.includes('project')) {
    return 'claude';
  }
  if (lowerName === 'users.json') {
    return 'claude'; // Claude uses plural "users.json"
  }

  if (Array.isArray(parsed) && parsed.length > 0) {
    if (parsed[0].chat_messages) return 'claude';
    if (parsed[0].content && parsed[0].uuid) return 'claude';
    if (parsed[0].mapping && parsed[0].conversation_id) return 'chatgpt';
    if (parsed[0].title && parsed[0].mapping) return 'chatgpt';
  }

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    if (parsed.conversations && Array.isArray(parsed.conversations)) {
      if (parsed.conversations[0]?.chat_messages) return 'claude';
      if (parsed.conversations[0]?.mapping) return 'chatgpt';
    }
  }

  return 'unknown';
}

// ---------------------------------------------------------------------------
// POST /api/extract/sync — synchronous extraction (supports multiple files)
// ---------------------------------------------------------------------------

router.post(
  '/sync',
  requireAuth,
  multiUploadMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.sub as string | undefined;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Support both single file (req.file) and multiple files (req.files)
      const uploadedFiles: Express.Multer.File[] = [];
      if (Array.isArray(req.files)) {
        uploadedFiles.push(...req.files);
      } else if (req.file) {
        uploadedFiles.push(req.file);
      }

      if (uploadedFiles.length === 0) {
        res.status(400).json({ error: 'No files uploaded. Use field name "conversations".' });
        return;
      }

      console.log(`[Extract/Sync] Processing ${uploadedFiles.length} file(s) for user ${userId}`);

      // Read all files
      const fileContents: Record<string, string> = {};
      const filePaths: string[] = [];
      for (const f of uploadedFiles) {
        filePaths.push(f.path);
        fileContents[f.originalname] = fs.readFileSync(f.path, 'utf-8');
      }

      // Classify each file
      const fileFormats: Record<string, FileFormat> = {};
      let overallFormat: 'chatgpt' | 'claude' | 'unknown' = 'unknown';
      for (const [filename, content] of Object.entries(fileContents)) {
        try {
          const parsed = JSON.parse(content);
          const fmt = detectFormat(parsed, filename);
          fileFormats[filename] = fmt;
          if (fmt === 'chatgpt' && overallFormat === 'unknown') overallFormat = 'chatgpt';
          if (fmt === 'chatgpt-meta' && overallFormat === 'unknown') overallFormat = 'chatgpt';
          if (fmt === 'claude') overallFormat = 'claude';
        } catch {
          fileFormats[filename] = 'unknown';
        }
      }

      console.log(`[Extract/Sync] Detected format: ${overallFormat}, files: ${JSON.stringify(fileFormats)}`);

      let extractionResult: ExtractionResult;

      if (overallFormat === 'claude') {
        // Claude format — use Claude parser
        const parser = new ClaudeExportParser(userId);
        extractionResult = parser.parseMultiple(fileContents);
      } else {
        // ChatGPT format — merge all conversation-*.json files, extract user info from metadata
        const conversationArrays: any[] = [];
        let chatgptUser: any = null;
        let chatgptFeedback: any[] = [];

        for (const [filename, content] of Object.entries(fileContents)) {
          try {
            const parsed = JSON.parse(content);
            const fmt = fileFormats[filename];

            if (fmt === 'chatgpt') {
              // Conversation files — merge arrays
              if (Array.isArray(parsed)) {
                conversationArrays.push(...parsed);
              }
            } else if (fmt === 'chatgpt-meta') {
              // user.json — extract profile info
              if (filename.toLowerCase() === 'user.json' && parsed && !Array.isArray(parsed)) {
                chatgptUser = parsed;
              }
              // message_feedback.json — extract preferences
              if (filename.toLowerCase() === 'message_feedback.json' && Array.isArray(parsed)) {
                chatgptFeedback = parsed;
              }
            }
          } catch {}
        }

        // If no conversations found, try parsing all unknown files as conversations
        if (conversationArrays.length === 0) {
          for (const [filename, content] of Object.entries(fileContents)) {
            if (fileFormats[filename] === 'unknown') {
              try {
                const parsed = JSON.parse(content);
                if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].mapping) {
                  conversationArrays.push(...parsed);
                }
              } catch {}
            }
          }
        }

        // Parse merged conversations
        const parser = new ChatGPTExportParser(userId);
        if (conversationArrays.length > 0) {
          extractionResult = parser.parse(conversationArrays);
        } else {
          // No conversation data at all — create empty result
          extractionResult = {
            profile_id: userId,
            user_id: userId,
            schema_version: '1.0',
            signals: [],
            conversation_count: 0,
            message_count: 0,
            stats: {
              conversations_total: 0,
              conversations_processed: 0,
              conversations_skipped: 0,
              messages_total: 0,
              messages_processed: 0,
              messages_skipped: 0,
              signals_by_dimension: {
                factual_profile: 0,
                reasoning_style: 0,
                communication_profile: 0,
                knowledge_graph: 0,
                emotional_fingerprint: 0,
              },
            },
            extraction_errors: [],
          };
        }

        // Add extra signals from ChatGPT user.json
        if (chatgptUser) {
          if (chatgptUser.email) {
            extractionResult.signals.push({
              id: uuidv4(),
              dimension: 'factual_profile',
              sub_dimension: 'email',
              value: chatgptUser.email,
              confidence: 0.95,
              source: { file: 'user.json', provider: 'chatgpt' } as any,
              extraction_method: 'direct_export',
            });
          }
          if (chatgptUser.phone_number) {
            extractionResult.signals.push({
              id: uuidv4(),
              dimension: 'factual_profile',
              sub_dimension: 'phone',
              value: chatgptUser.phone_number,
              confidence: 0.95,
              source: { file: 'user.json', provider: 'chatgpt' } as any,
              extraction_method: 'direct_export',
            });
          }
          if (chatgptUser.chatgpt_plus_user !== undefined) {
            extractionResult.signals.push({
              id: uuidv4(),
              dimension: 'factual_profile',
              sub_dimension: 'subscription',
              value: chatgptUser.chatgpt_plus_user ? 'ChatGPT Plus' : 'ChatGPT Free',
              confidence: 0.99,
              source: { file: 'user.json', provider: 'chatgpt' } as any,
              extraction_method: 'direct_export',
            });
          }
        }

        // Add feedback preferences signal
        if (chatgptFeedback.length > 0) {
          const thumbsUp = chatgptFeedback.filter(f => f.rating === 'thumbs_up').length;
          const thumbsDown = chatgptFeedback.filter(f => f.rating === 'thumbs_down').length;
          extractionResult.signals.push({
            id: uuidv4(),
            dimension: 'emotional_fingerprint',
            sub_dimension: 'feedback_ratio',
            value: `${thumbsUp} positive / ${thumbsDown} negative`,
            confidence: 0.85,
            source: { file: 'message_feedback.json', provider: 'chatgpt' } as any,
            extraction_method: 'pattern_analysis',
          });
        }
      }

      console.log(
        `[Extract/Sync] Parsed ${extractionResult.conversation_count} conversations, ` +
          `${extractionResult.message_count} messages, ${extractionResult.signals.length} signals`
      );

      if (extractionResult.signals.length === 0) {
        res.status(422).json({
          error: 'No signals could be extracted from the uploaded file(s). Make sure you uploaded the correct export files.',
          details: {
            files: Object.keys(fileContents),
            detectedFormat: format,
            conversations: extractionResult.conversation_count,
            messages: extractionResult.message_count,
            errors: extractionResult.extraction_errors,
          },
        });
        return;
      }

      // Convert signals to LMEF profile structure
      const profile = signalsToProfile(extractionResult.signals);
      const profileId = uuidv4();

      // Deep merge with existing profile if one exists
      let savedProfileId: string;
      try {
        const existingResult = await pool.query(
          'SELECT id, factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint FROM lmef_profiles WHERE user_id = $1 AND is_primary = TRUE LIMIT 1',
          [userId]
        );

        if (existingResult.rows.length > 0) {
          // Deep merge each dimension
          const existing = existingResult.rows[0];
          const dims = ['factual_profile', 'reasoning_style', 'communication_profile', 'knowledge_graph', 'emotional_fingerprint'] as const;
          const merged: Record<string, any> = {};
          for (const dim of dims) {
            merged[dim] = deepMergeDimension(existing[dim] || {}, profile[dim] || {});
          }

          await pool.query(
            `UPDATE lmef_profiles SET
              factual_profile = $1::jsonb, reasoning_style = $2::jsonb,
              communication_profile = $3::jsonb, knowledge_graph = $4::jsonb,
              emotional_fingerprint = $5::jsonb, updated_at = NOW()
            WHERE id = $6`,
            [
              JSON.stringify(merged.factual_profile),
              JSON.stringify(merged.reasoning_style),
              JSON.stringify(merged.communication_profile),
              JSON.stringify(merged.knowledge_graph),
              JSON.stringify(merged.emotional_fingerprint),
              existing.id,
            ]
          );
          savedProfileId = existing.id;
        } else {
          // No existing profile — insert fresh
          const result = await pool.query(
            `INSERT INTO lmef_profiles (id, user_id, schema_version, is_primary, version,
              factual_profile, reasoning_style, communication_profile,
              knowledge_graph, emotional_fingerprint, privacy_metadata,
              created_at, updated_at)
            VALUES ($1, $2, '1.0', TRUE, 1, $3, $4, $5, $6, $7, '{}'::jsonb, NOW(), NOW())
            RETURNING id`,
            [
              profileId, userId,
              JSON.stringify(profile.factual_profile),
              JSON.stringify(profile.reasoning_style),
              JSON.stringify(profile.communication_profile),
              JSON.stringify(profile.knowledge_graph),
              JSON.stringify(profile.emotional_fingerprint),
            ]
          );
          savedProfileId = result.rows[0].id;
        }
      } catch (dbErr: any) {
        console.error('[Extract/Sync] DB error:', dbErr.message);
        try {
          await pool.query(
            `INSERT INTO lmef_profiles (id, user_id, schema_version, version, factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint, privacy_metadata, created_at, updated_at)
             VALUES ($1, $2, '1.0', 1, $3, $4, $5, $6, $7, '{}'::jsonb, NOW(), NOW())`,
            [profileId, userId,
              JSON.stringify(profile.factual_profile),
              JSON.stringify(profile.reasoning_style),
              JSON.stringify(profile.communication_profile),
              JSON.stringify(profile.knowledge_graph),
              JSON.stringify(profile.emotional_fingerprint)],
          );
          savedProfileId = profileId;
        } catch (dbErr2: any) {
          console.error('[Extract/Sync] DB fallback error:', dbErr2.message);
          res.status(200).json({
            profileId: null, profile,
            extraction: {
              conversationCount: extractionResult.conversation_count,
              messageCount: extractionResult.message_count,
              signalCount: extractionResult.signals.length,
              stats: extractionResult.stats,
              errors: extractionResult.extraction_errors,
            },
            warning: 'Profile data extracted but could not be saved to database: ' + dbErr2.message,
          });
          return;
        }
      }

      // Clean up uploaded files (best effort)
      for (const fp of filePaths) {
        try { fs.unlinkSync(fp); } catch {}
      }

      // Track which provider contributed which keys (stored in privacy_metadata.source_map)
      const sourceMap: Record<string, string> = {};
      for (const signal of extractionResult.signals) {
        const dimKey = signal.dimension; // e.g. "factual_profile"
        const subKey = signal.sub_dimension; // e.g. "email"
        const provider = (signal.source as any)?.provider || overallFormat || 'unknown';
        sourceMap[`${dimKey}.${subKey}`] = provider;
      }

      try {
        await pool.query(
          `UPDATE lmef_profiles
           SET privacy_metadata = COALESCE(privacy_metadata, '{}'::jsonb) ||
               jsonb_build_object('source_map', COALESCE(privacy_metadata->'source_map', '{}'::jsonb) || $1::jsonb),
               updated_at = NOW()
           WHERE user_id = $2 AND is_primary = TRUE`,
          [JSON.stringify(sourceMap), userId],
        );
      } catch (srcErr: any) {
        console.warn('[Extract/Sync] Could not update source map:', srcErr.message);
      }

      // Update elements_synced per provider based on source map counts
      try {
        const providerCounts: Record<string, number> = {};
        for (const key of Object.values(sourceMap)) {
          const provider = key === 'chatgpt' ? 'chatgpt' : key === 'claude' ? 'claude' : key === 'gemini' ? 'gemini' : key;
          providerCounts[provider] = (providerCounts[provider] || 0) + 1;
        }
        // Also count by the overall format for signals not in source map
        if (overallFormat && !Object.keys(providerCounts).length) {
          providerCounts[overallFormat] = extractionResult.signals.length;
        }
        for (const [provider, count] of Object.entries(providerCounts)) {
          await pool.query(
            `UPDATE model_connections SET elements_synced = $1, last_sync_at = NOW(), updated_at = NOW()
             WHERE user_id = $2 AND provider = $3`,
            [count, userId, provider],
          );
        }
      } catch (syncErr: any) {
        console.warn('[Extract/Sync] Could not update model sync count:', syncErr.message);
      }

      console.log(`[Extract/Sync] Profile saved: ${savedProfileId}`);

      // Fire enriched extraction in the background (don't block response)
      if (process.env.OPENAI_API_KEY) {
        (async () => {
          try {
            const { extractEnrichedLMEFProfile } = require('../services/extraction/nlp-extractor');
            console.log('[Extract/Sync] Starting enriched extraction...');

            // Convert ExtractedSignal[] into ParsedConversationSignals format
            // that chunkSignals() expects (it looks for .messages array)
            const syntheticSignals = {
              messages: extractionResult.signals.map((sig: any) => ({
                role: 'user',
                content: `[${sig.dimension}.${sig.sub_dimension}]: ${typeof sig.value === 'object' ? JSON.stringify(sig.value) : sig.value} (evidence: ${(sig.raw_evidence || []).join('; ')})`,
              })),
            };

            const enrichedResult = await extractEnrichedLMEFProfile({
              userId,
              signals: syntheticSignals,
              jobId: `enriched-${savedProfileId}`,
            });

            const ep = enrichedResult.enrichedProfile;

            // Deep merge enriched data with existing profile
            const currentProfile = await pool.query(
              'SELECT factual_profile, reasoning_style, communication_profile, knowledge_graph, emotional_fingerprint FROM lmef_profiles WHERE id = $1',
              [savedProfileId]
            );
            const cur = currentProfile.rows[0] || {};
            const dims = ['factual_profile', 'reasoning_style', 'communication_profile', 'knowledge_graph', 'emotional_fingerprint'] as const;
            const mergedEnriched: Record<string, any> = {};
            for (const dim of dims) {
              mergedEnriched[dim] = deepMergeDimension(cur[dim] || {}, ep[dim] || {});
            }

            await pool.query(
              `UPDATE lmef_profiles SET
                factual_profile = $1::jsonb,
                reasoning_style = $2::jsonb,
                communication_profile = $3::jsonb,
                knowledge_graph = $4::jsonb,
                emotional_fingerprint = $5::jsonb,
                privacy_metadata = COALESCE(privacy_metadata, '{}'::jsonb) || $6::jsonb,
                updated_at = NOW()
              WHERE id = $7`,
              [
                JSON.stringify(mergedEnriched.factual_profile),
                JSON.stringify(mergedEnriched.reasoning_style),
                JSON.stringify(mergedEnriched.communication_profile),
                JSON.stringify(mergedEnriched.knowledge_graph),
                JSON.stringify(mergedEnriched.emotional_fingerprint),
                JSON.stringify({
                  enrichment_metadata: {
                    enriched: true,
                    enriched_at: new Date().toISOString(),
                    identity_summary: ep.identity_summary,
                    tokens_used: enrichedResult.tokensUsed,
                    duration_ms: enrichedResult.durationMs,
                  },
                }),
                savedProfileId,
              ],
            );
            console.log(`[Extract/Sync] Enriched profile saved for ${savedProfileId} (${enrichedResult.durationMs}ms)`);
          } catch (enrichErr: any) {
            console.warn('[Extract/Sync] Enriched extraction failed (non-fatal):', enrichErr.message);
          }
        })();
      }

      res.status(200).json({
        profileId: savedProfileId,
        profile,
        extraction: {
          conversationCount: extractionResult.conversation_count,
          messageCount: extractionResult.message_count,
          signalCount: extractionResult.signals.length,
          stats: extractionResult.stats,
          errors: extractionResult.extraction_errors,
        },
        enrichmentStarted: !!process.env.OPENAI_API_KEY,
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
