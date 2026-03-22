import { PublicApiContext, PublicProfileCreateInput } from './types';
import {
  createProfile,
  getProfileById,
} from '../lmef/profiles/profileService';

export async function createPublicProfile(
  ctx: PublicApiContext,
  input: PublicProfileCreateInput
): Promise<Record<string, unknown>> {
  const profile = await createProfile(ctx.userId, input as any);
  return profile as unknown as Record<string, unknown>;
}

export async function getPublicProfile(
  ctx: PublicApiContext,
  profileId: string
): Promise<Record<string, unknown>> {
  const profile = await getProfileById(profileId);

  if (!profile) {
    const err: any = new Error('Profile not found');
    err.statusCode = 404;
    throw err;
  }

  if ((profile as any).user_id !== ctx.userId) {
    const err: any = new Error('Profile not found');
    err.statusCode = 404;
    throw err;
  }

  return profile as unknown as Record<string, unknown>;
}