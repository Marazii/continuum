import { Request, Response, NextFunction } from 'express';
import { getUserTier } from '../billing/billing.service';
import { AdminService } from '../../services/enterprise/admin.service';
import { UnauthorizedError, ForbiddenError, EnterpriseTierRequiredError } from '../errors/enterprise.errors';

const adminService = new AdminService();

/**
 * requireEnterpriseTier
 *
 * Must run AFTER `authenticate`.
 * Calls billingService.getUserTier(req.user.userId).
 * If tier !== 'enterprise', responds 403 { error: 'Enterprise tier required' }.
 * Caches tier on req.enterpriseTier for downstream use.
 */
export async function requireEnterpriseTier(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = (req as any).user;

    if (!user || !user.userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const tier = await getUserTier(user.userId);

    if (tier !== 'enterprise') {
      res.status(403).json({ error: 'Enterprise tier required' });
      return;
    }

    (req as any).enterpriseTier = tier;
    next();
  } catch (err) {
    if (err instanceof EnterpriseTierRequiredError) {
      res.status(403).json({ error: 'Enterprise tier required' });
      return;
    }
    next(err);
  }
}

/**
 * requireEnterpriseAdmin
 *
 * Must run AFTER requireEnterpriseTier.
 * Calls adminService.resolveAdminOrg(req.user.userId).
 * If user has no admin membership → 403 { error: 'Enterprise admin role required' }.
 * Attaches req.orgId (string) for downstream route handlers.
 */
export async function requireEnterpriseAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = (req as any).user;

    if (!user || !user.userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const orgId = await adminService.resolveAdminOrg(user.userId);
    (req as any).orgId = orgId;
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      res.status(403).json({ error: 'Enterprise admin role required' });
      return;
    }
    if (err instanceof ForbiddenError) {
      res.status(403).json({ error: 'Enterprise admin role required' });
      return;
    }
    next(err);
  }
}

/**
 * requireOrgMembership
 *
 * Verifies req.user.userId is an active member of req.orgId.
 * Used on employee self-service routes (non-admin).
 * If not a member → 403 { error: 'Not a member of this organization' }.
 */
export async function requireOrgMembership(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = (req as any).user;
    const orgId = (req as any).orgId;

    if (!user || !user.userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!orgId) {
      res.status(403).json({ error: 'Not a member of this organization' });
      return;
    }

    const employees = await adminService.listEmployees(orgId);
    const isMember = employees.some(
      (emp) => emp.userId === user.userId && emp.status === 'active'
    );

    if (!isMember) {
      res.status(403).json({ error: 'Not a member of this organization' });
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * preventCrossOrgAccess
 *
 * For routes with :userId param.
 * After requireEnterpriseAdmin resolves req.orgId,
 * checks that the target userId is actually in req.orgId.
 * If not → 403 { error: 'Access denied: user not in your organization' }.
 */
export async function preventCrossOrgAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orgId = (req as any).orgId;
    const targetUserId = req.params.userId;

    if (!orgId) {
      res.status(403).json({ error: 'Access denied: user not in your organization' });
      return;
    }

    if (!targetUserId) {
      res.status(400).json({ error: 'Missing userId parameter' });
      return;
    }

    const employees = await adminService.listEmployees(orgId);
    const isInOrg = employees.some((emp) => emp.userId === targetUserId);

    if (!isInOrg) {
      res.status(403).json({ error: 'Access denied: user not in your organization' });
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
}