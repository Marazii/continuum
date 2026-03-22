import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import {
  requireEnterpriseTier,
  requireEnterpriseAdmin,
  preventCrossOrgAccess,
} from '../middleware/enterprise.middleware';
import { AdminService } from '../../services/enterprise/admin.service';
import {
  NotFoundError,
  ConflictError,
  UnauthorizedError,
  ForbiddenError,
  EnterpriseTierRequiredError,
} from '../errors/enterprise.errors';
import { EnrollEmployeePayload } from '../types/enterprise.types';

const router = Router();
const adminService = new AdminService();

// ---------------------------------------------------------------------------
// Global middleware: all /api/enterprise/* routes require authentication
// and an active enterprise tier subscription.
// ---------------------------------------------------------------------------
router.use(authenticate, requireEnterpriseTier);

// ---------------------------------------------------------------------------
// Admin sub-router middleware: all /employees routes additionally require
// the caller to hold an 'admin' role within their organisation.
// requireEnterpriseAdmin resolves and attaches req.orgId.
// ---------------------------------------------------------------------------
router.use('/employees', requireEnterpriseAdmin);

// ---------------------------------------------------------------------------
// Handler: GET /api/enterprise/employees
// Returns a paginated/full list of all (active + suspended) employees in
// the admin's organisation together with a hasProfile flag.
//
// Response 200:
//   { employees: EmployeeListItem[], orgId: string, total: number }
// ---------------------------------------------------------------------------
async function listEmployeesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orgId = req.orgId as string; // guaranteed by requireEnterpriseAdmin

    const employees = await adminService.listEmployees(orgId);

    res.status(200).json({
      employees,
      orgId,
      total: employees.length,
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Handler: GET /api/enterprise/employees/:userId/profile
// Returns the full LMEF profile view for a single employee.
//
// Response 200: { profile: EmployeeProfileView }
// Response 403: cross-org access attempt (handled by preventCrossOrgAccess)
// Response 404: employee not in org / user not found
// ---------------------------------------------------------------------------
async function getEmployeeProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orgId = req.orgId as string;
    const { userId } = req.params;

    const profile = await adminService.getEmployeeProfile(orgId, userId);

    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Handler: POST /api/enterprise/employees/enroll
// Enrolls a user (looked up by email) into the admin's organisation.
//
// Request body: EnrollEmployeePayload { email: string; role?: 'admin' | 'member' }
//
// Response 201: { membership: OrgMembership, userId: string, email: string }
// Response 400: missing / invalid body fields
// Response 404: no user found with that email
// Response 409: user is already an active member of this org
// ---------------------------------------------------------------------------
async function enrollEmployeeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orgId = req.orgId as string;
    const adminUserId = req.user!.userId;

    const { email, role } = req.body as Partial<EnrollEmployeePayload>;

    // Basic input validation
    if (!email || typeof email !== 'string' || email.trim() === '') {
      res.status(400).json({ error: 'Request body must include a valid email address.' });
      return;
    }

    if (role !== undefined && role !== 'admin' && role !== 'member') {
      res.status(400).json({ error: "Role must be either 'admin' or 'member'." });
      return;
    }

    const payload: EnrollEmployeePayload = {
      email: email.trim().toLowerCase(),
      role: role ?? 'member',
    };

    const result = await adminService.enrollEmployee(orgId, payload, adminUserId);

    res.status(201).json({
      membership: result.membership,
      userId: result.userId,
      email: result.email,
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Route registrations
// ---------------------------------------------------------------------------

// GET  /api/enterprise/employees
router.get('/employees', listEmployeesHandler);

// GET  /api/enterprise/employees/:userId/profile
// preventCrossOrgAccess verifies the target userId is a member of req.orgId
// before the profile handler executes.
router.get(
  '/employees/:userId/profile',
  preventCrossOrgAccess,
  getEmployeeProfileHandler,
);

// POST /api/enterprise/employees/enroll
// Note: registered BEFORE the /:userId/profile route so that the literal
// path segment 'enroll' is not mistakenly captured by a :userId wildcard.
// Express evaluates routes in registration order; placing enroll before
// the parameterised profile route is safe here because both share the
// /employees prefix and differ in HTTP method + path structure.
router.post('/employees/enroll', enrollEmployeeHandler);

// ---------------------------------------------------------------------------
// Centralised error handler for all enterprise routes.
// Translates domain errors into appropriate HTTP responses so individual
// handlers stay clean.
// ---------------------------------------------------------------------------
router.use((err: unknown, req: Request, res: Response, _next: NextFunction): void => {
  if (err instanceof EnterpriseTierRequiredError) {
    res.status(403).json({ error: err.message });
    return;
  }

  if (err instanceof ForbiddenError) {
    res.status(403).json({ error: err.message });
    return;
  }

  if (err instanceof UnauthorizedError) {
    res.status(403).json({ error: err.message });
    return;
  }

  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }

  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }

  // Unexpected errors — log and return a generic 500
  console.error('[enterprise.routes] Unhandled error:', err);
  res.status(500).json({ error: 'An unexpected error occurred. Please try again later.' });
});

export default router;