import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { authMiddleware } from '../../middleware/auth.middleware';
import { enterpriseMiddleware } from '../../middleware/enterprise.middleware';
import { ComplianceReportService, ReportQueryParams } from '../../services/compliance/report.service';
import { CompliancePdfRenderer } from '../../services/compliance/pdf.renderer';
import { ConsentTimelineService } from '../../services/consent/timeline.service';
import { ContextInventoryService } from '../../services/context/inventory.service';
import { EnterpriseAdminService } from '../../services/enterprise/admin.service';
import { COMPLIANCE_REPORT_JSON_SCHEMA } from '../../services/compliance/report.schema';

const router = Router();

// ---------------------------------------------------------------------------
// Service instantiation
// ---------------------------------------------------------------------------
const consentTimeline = new ConsentTimelineService();
const contextInventory = new ContextInventoryService();
const enterpriseAdmin = new EnterpriseAdminService();

const reportService = new ComplianceReportService(
  consentTimeline,
  contextInventory,
  enterpriseAdmin,
);
const pdfRenderer = new CompliancePdfRenderer();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseDateParam(value: unknown, fieldName: string): Date {
  if (!value || typeof value !== 'string') {
    throw new Error(`Query parameter '${fieldName}' is required and must be an ISO 8601 date string`);
  }
  const d = new Date(value);
  if (isNaN(d.getTime())) {
    throw new Error(`Query parameter '${fieldName}' is not a valid date: ${value}`);
  }
  return d;
}

function parseFormatParam(value: unknown): 'pdf' | 'json' | 'both' {
  if (!value) return 'json';
  if (value === 'pdf' || value === 'json' || value === 'both') return value;
  throw new Error(`Query parameter 'format' must be one of: pdf, json, both`);
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/**
 * GET /enterprise/compliance/report
 *
 * Generate and return a compliance report for the requesting admin's organisation.
 *
 * Query params:
 *   from     – ISO 8601 start date (inclusive), required
 *   to       – ISO 8601 end date   (inclusive), required
 *   format   – "pdf" | "json" | "both" (default: "json")
 *
 * Response:
 *   format=json  → 200 application/json
 *   format=pdf   → 200 application/pdf (binary)
 *   format=both  → 200 multipart/mixed (JSON part + PDF part)
 */
router.get(
  '/report',
  authMiddleware,
  enterpriseMiddleware,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    // ------------------------------------------------------------------
    // 1. Parse & validate query parameters
    // ------------------------------------------------------------------
    let from: Date;
    let to: Date;
    let format: 'pdf' | 'json' | 'both';

    try {
      from = parseDateParam(req.query.from, 'from');
      to = parseDateParam(req.query.to, 'to');
      format = parseFormatParam(req.query.format);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid request parameters';
      res.status(400).json({ error: 'bad_request', message });
      return;
    }

    if (from > to) {
      res.status(400).json({
        error: 'bad_request',
        message: "'from' date must be before or equal to 'to' date",
      });
      return;
    }

    // Max window: 2 years (GDPR Article 30 retention scope guard)
    const TWO_YEARS_MS = 2 * 365 * 24 * 60 * 60 * 1000;
    if (to.getTime() - from.getTime() > TWO_YEARS_MS) {
      res.status(400).json({
        error: 'bad_request',
        message: 'Report period cannot exceed 2 years',
      });
      return;
    }

    // ------------------------------------------------------------------
    // 2. Extract authenticated admin context from request
    //    (authMiddleware attaches req.user; enterpriseMiddleware confirms role)
    // ------------------------------------------------------------------
    const adminUser = (req as Request & { user?: { id: string; orgId: string } }).user;

    if (!adminUser?.id || !adminUser?.orgId) {
      res.status(401).json({ error: 'unauthorized', message: 'Admin identity not resolved' });
      return;
    }

    const params: ReportQueryParams = {
      orgId: adminUser.orgId,
      adminUserId: adminUser.id,
      from,
      to,
      format,
    };

    // ------------------------------------------------------------------
    // 3. Generate the compliance report
    // ------------------------------------------------------------------
    const report = await reportService.generateReport(params);

    // ------------------------------------------------------------------
    // 4. Return response in requested format
    // ------------------------------------------------------------------
    if (format === 'json') {
      res.status(200).json(report);
      return;
    }

    if (format === 'pdf') {
      const pdfBuffer = await pdfRenderer.render(report);
      const filename = `compliance-report-${report.reportId}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.status(200).end(pdfBuffer);
      return;
    }

    // format === 'both' — multipart/mixed response
    if (format === 'both') {
      const pdfBuffer = await pdfRenderer.render(report);
      const boundary = `complianceBoundary_${uuidv4().replace(/-/g, '')}`;
      const jsonString = JSON.stringify(report, null, 2);
      const filename = `compliance-report-${report.reportId}.pdf`;

      const jsonPart =
        `--${boundary}\r\n` +
        `Content-Type: application/json\r\n` +
        `Content-Disposition: inline; name="report.json"\r\n` +
        `\r\n` +
        `${jsonString}\r\n`;

      const pdfPartHeader =
        `--${boundary}\r\n` +
        `Content-Type: application/pdf\r\n` +
        `Content-Disposition: attachment; filename="${filename}"\r\n` +
        `Content-Length: ${pdfBuffer.length}\r\n` +
        `\r\n`;

      const closingBoundary = `\r\n--${boundary}--\r\n`;

      const jsonPartBuffer = Buffer.from(jsonPart, 'utf8');
      const pdfPartHeaderBuffer = Buffer.from(pdfPartHeader, 'utf8');
      const closingBuffer = Buffer.from(closingBoundary, 'utf8');

      const combined = Buffer.concat([
        jsonPartBuffer,
        pdfPartHeaderBuffer,
        pdfBuffer,
        closingBuffer,
      ]);

      res.setHeader('Content-Type', `multipart/mixed; boundary="${boundary}"`);
      res.setHeader('Content-Length', combined.length);
      res.status(200).end(combined);
      return;
    }
  }),
);

/**
 * GET /enterprise/compliance/report/schema
 *
 * Returns the JSON Schema (draft-07) used to validate compliance reports.
 * Useful for downstream consumers and DPO tooling.
 */
router.get(
  '/report/schema',
  authMiddleware,
  enterpriseMiddleware,
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json(COMPLIANCE_REPORT_JSON_SCHEMA);
  }),
);

/**
 * GET /enterprise/compliance/report/history
 *
 * Returns the report_audit_log entries for the admin's organisation,
 * i.e. a list of previously generated reports with metadata (no full data).
 *
 * Query params:
 *   limit   – max records to return (default: 20, max: 100)
 *   offset  – pagination offset (default: 0)
 */
router.get(
  '/report/history',
  authMiddleware,
  enterpriseMiddleware,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const adminUser = (req as Request & { user?: { id: string; orgId: string } }).user;

    if (!adminUser?.id || !adminUser?.orgId) {
      res.status(401).json({ error: 'unauthorized', message: 'Admin identity not resolved' });
      return;
    }

    // Parse pagination params
    const rawLimit = parseInt((req.query.limit as string) || '20', 10);
    const rawOffset = parseInt((req.query.offset as string) || '0', 10);

    const limit = isNaN(rawLimit) || rawLimit < 1 ? 20 : Math.min(rawLimit, 100);
    const offset = isNaN(rawOffset) || rawOffset < 0 ? 0 : rawOffset;

    const history = await reportService.getReportHistory({
      orgId: adminUser.orgId,
      limit,
      offset,
    });

    res.status(200).json({
      orgId: adminUser.orgId,
      limit,
      offset,
      total: history.total,
      records: history.records,
    });
  }),
);

/**
 * POST /enterprise/compliance/report/preview
 *
 * Generate a lightweight compliance summary (no full data subject PII) for
 * preview / dashboard display without creating a full audit-log entry.
 *
 * Body:
 *   { from: string; to: string }
 */
router.post(
  '/report/preview',
  authMiddleware,
  enterpriseMiddleware,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const adminUser = (req as Request & { user?: { id: string; orgId: string } }).user;

    if (!adminUser?.id || !adminUser?.orgId) {
      res.status(401).json({ error: 'unauthorized', message: 'Admin identity not resolved' });
      return;
    }

    let from: Date;
    let to: Date;

    try {
      from = parseDateParam(req.body?.from, 'from');
      to = parseDateParam(req.body?.to, 'to');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid request body';
      res.status(400).json({ error: 'bad_request', message });
      return;
    }

    if (from > to) {
      res.status(400).json({
        error: 'bad_request',
        message: "'from' date must be before or equal to 'to' date",
      });
      return;
    }

    const summary = await reportService.generateSummaryPreview({
      orgId: adminUser.orgId,
      adminUserId: adminUser.id,
      from,
      to,
    });

    res.status(200).json(summary);
  }),
);

// ---------------------------------------------------------------------------
// Error handler scoped to this router
// ---------------------------------------------------------------------------
router.use((err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
  if (process.env.NODE_ENV !== 'test') {
    console.error('[compliance.routes] Unhandled error:', err);
  }

  if (err instanceof Error) {
    // Surface known validation / not-found errors with 4xx
    const msg = err.message.toLowerCase();

    if (
      msg.includes('not found') ||
      msg.includes('does not exist') ||
      msg.includes('no organisation')
    ) {
      res.status(404).json({ error: 'not_found', message: err.message });
      return;
    }

    if (
      msg.includes('unauthorized') ||
      msg.includes('forbidden') ||
      msg.includes('access denied')
    ) {
      res.status(403).json({ error: 'forbidden', message: err.message });
      return;
    }

    if (
      msg.includes('invalid') ||
      msg.includes('required') ||
      msg.includes('bad request')
    ) {
      res.status(400).json({ error: 'bad_request', message: err.message });
      return;
    }
  }

  res.status(500).json({
    error: 'internal_server_error',
    message: 'An unexpected error occurred while processing the compliance report',
  });
});

export default router;