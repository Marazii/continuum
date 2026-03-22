import { LMEFProfile } from './lmef.types';
import { AuthUser } from './auth.types';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  ownerUserId: string;
  tier: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrgMembership {
  id: string;
  orgId: string;
  userId: string;
  role: 'admin' | 'member';
  enrolledAt: Date;
  enrolledBy: string | null;
  status: 'active' | 'suspended' | 'removed';
}

export interface EmployeeListItem {
  userId: string;
  email: string;
  role: 'admin' | 'member';
  enrolledAt: string; // ISO 8601
  status: 'active' | 'suspended' | 'removed';
  hasProfile: boolean;
}

export interface EmployeeProfileView {
  userId: string;
  email: string;
  orgId: string;
  role: 'admin' | 'member';
  enrolledAt: string;
  status: string;
  lmefProfile: LMEFProfile | null;
}

export interface EnrollEmployeePayload {
  email: string; // look up user by email
  role?: 'admin' | 'member'; // default 'member'
}

export interface EnrollEmployeeResult {
  membership: OrgMembership;
  userId: string;
  email: string;
}

// Extend existing AuthUser with enterprise fields
export interface EnterpriseAuthUser extends AuthUser {
  orgId: string;
  orgRole: 'admin' | 'member';
}