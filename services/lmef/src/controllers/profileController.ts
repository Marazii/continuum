import { Request, Response, NextFunction } from 'express';
import {
  createProfile,
  getProfile,
  updateProfile,
  deleteProfile,
  getProfileVersions,
} from '../services/profileService';
import { CreateProfileBody, UpdateProfileBody } from '../types/profile';

export async function createProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user.id as string;
    const body = req.body as CreateProfileBody;
    const result = await createProfile(userId, body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user.id as string;
    const profileId = req.params.id;
    const result = await getProfile(profileId, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function updateProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user.id as string;
    const profileId = req.params.id;
    const body = req.body as UpdateProfileBody;
    const result = await updateProfile(profileId, userId, body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user.id as string;
    const profileId = req.params.id;
    await deleteProfile(profileId, userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function getProfileVersionsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user.id as string;
    const profileId = req.params.id;
    const result = await getProfileVersions(profileId, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}