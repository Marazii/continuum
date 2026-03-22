import { Organization, OrgMembership, EmployeeListItem, EmployeeProfileView, EnrollEmployeePayload, EnrollEmployeeResult } from '../../src/types/enterprise.types';
import { getProfileByUserId } from '../../src/lmef/profile.service';
import { NotFoundError, ConflictError, UnauthorizedError } from '../../src/errors/enterprise.errors';
import db from '../../src/db/index';

export class AdminService {
  /**
   * Fetch org by ID. Returns null if not found.
   */
  async getOrganizationById(orgId: string): Promise<Organization | null> {
    const row = await db('organizations')
      .where({ id: orgId })
      .first();

    if (!row) {
      return null;
    }

    return this.mapOrganization(row);
  }

  /**
   * List all active+suspended members of an org with hasProfile flag.
   * Joins org_memberships → users → lmef_profiles (left join).
   * Ordered by enrolledAt DESC.
   */
  async listEmployees(orgId: string): Promise<EmployeeListItem[]> {
    const rows = await db('org_memberships as om')
      .join('users as u', 'om.user_id', 'u.id')
      .leftJoin('lmef_profiles as lp', 'om.user_id', 'lp.user_id')
      .where('om.org_id', orgId)
      .whereIn('om.status', ['active', 'suspended'])
      .select(
        'om.user_id as userId',
        'u.email',
        'om.role',
        'om.enrolled_at as enrolledAt',
        'om.status',
        db.raw('CASE WHEN lp.user_id IS NOT NULL THEN true ELSE false END as "hasProfile"')
      )
      .orderBy('om.enrolled_at', 'desc');

    return rows.map((row: any) => ({
      userId: row.userId,
      email: row.email,
      role: row.role as 'admin' | 'member',
      enrolledAt: row.enrolledAt instanceof Date ? row.enrolledAt.toISOString() : String(row.enrolledAt),
      status: row.status as 'active' | 'suspended' | 'removed',
      hasProfile: Boolean(row.hasProfile),
    }));
  }

  /**
   * Get a single employee's full LMEF profile within an org.
   * Throws NotFoundError if userId is not a member of orgId.
   * Throws NotFoundError if user does not exist.
   * Returns lmefProfile: null if profile not yet created.
   */
  async getEmployeeProfile(orgId: string, userId: string): Promise<EmployeeProfileView> {
    const membershipRow = await db('org_memberships as om')
      .join('users as u', 'om.user_id', 'u.id')
      .where('om.org_id', orgId)
      .where('om.user_id', userId)
      .select(
        'om.user_id as userId',
        'u.email',
        'om.org_id as orgId',
        'om.role',
        'om.enrolled_at as enrolledAt',
        'om.status'
      )
      .first();

    if (!membershipRow) {
      throw new NotFoundError(`User ${userId} is not a member of organization ${orgId}`);
    }

    const userExists = await db('users').where({ id: userId }).first();
    if (!userExists) {
      throw new NotFoundError(`User ${userId} does not exist`);
    }

    const lmefProfile = await getProfileByUserId(userId);

    return {
      userId: membershipRow.userId,
      email: membershipRow.email,
      orgId: membershipRow.orgId,
      role: membershipRow.role as 'admin' | 'member',
      enrolledAt: membershipRow.enrolledAt instanceof Date
        ? membershipRow.enrolledAt.toISOString()
        : String(membershipRow.enrolledAt),
      status: membershipRow.status,
      lmefProfile: lmefProfile ?? null,
    };
  }

  /**
   * Enroll a user (looked up by email) into the org.
   * Throws ConflictError if user is already an active member.
   * Throws NotFoundError if no user with that email exists.
   * Re-activates a 'removed' membership if one exists (upsert).
   * Sets enrolledBy = adminUserId.
   */
  async enrollEmployee(
    orgId: string,
    payload: EnrollEmployeePayload,
    adminUserId: string
  ): Promise<EnrollEmployeeResult> {
    const { email, role = 'member' } = payload;

    const user = await db('users').where({ email }).first();
    if (!user) {
      throw new NotFoundError(`No user found with email ${email}`);
    }

    const userId: string = user.id;

    const existingMembership = await db('org_memberships')
      .where({ org_id: orgId, user_id: userId })
      .first();

    if (existingMembership) {
      if (existingMembership.status === 'active') {
        throw new ConflictError(`User ${email} is already an active member of this organization`);
      }

      // Re-activate a removed or suspended membership
      const [updatedMembership] = await db('org_memberships')
        .where({ org_id: orgId, user_id: userId })
        .update({
          status: 'active',
          role,
          enrolled_at: db.fn.now(),
          enrolled_by: adminUserId,
        })
        .returning('*');

      return {
        membership: this.mapMembership(updatedMembership),
        userId,
        email,
      };
    }

    const [newMembership] = await db('org_memberships')
      .insert({
        org_id: orgId,
        user_id: userId,
        role,
        enrolled_by: adminUserId,
        status: 'active',
      })
      .returning('*');

    return {
      membership: this.mapMembership(newMembership),
      userId,
      email,
    };
  }

  /**
   * Resolve orgId for a given adminUserId.
   * Returns the org where user has role='admin' and status='active'.
   * Throws UnauthorizedError if none found.
   */
  async resolveAdminOrg(adminUserId: string): Promise<string> {
    const membership = await db('org_memberships')
      .where({
        user_id: adminUserId,
        role: 'admin',
        status: 'active',
      })
      .first();

    if (!membership) {
      throw new UnauthorizedError(
        `User ${adminUserId} does not have admin membership in any organization`
      );
    }

    return membership.org_id as string;
  }

  // ─── Private Mappers ──────────────────────────────────────────────────────

  private mapOrganization(row: any): Organization {
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      ownerUserId: row.owner_user_id,
      tier: row.tier,
      createdAt: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
      updatedAt: row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at),
    };
  }

  private mapMembership(row: any): OrgMembership {
    return {
      id: row.id,
      orgId: row.org_id,
      userId: row.user_id,
      role: row.role as 'admin' | 'member',
      enrolledAt: row.enrolled_at instanceof Date ? row.enrolled_at : new Date(row.enrolled_at),
      enrolledBy: row.enrolled_by ?? null,
      status: row.status as 'active' | 'suspended' | 'removed',
    };
  }
}

export const adminService = new AdminService();