import { Request, Response, NextFunction } from 'express';
import { personaService } from '../../services/personas/persona.service';
import { PersonaError, PersonaErrorCode } from '../../services/personas/persona.types';
import { validateCreatePersona, validateUpdatePersona } from './persona.validator';

function mapPersonaErrorToStatus(code: PersonaErrorCode): number {
  switch (code) {
    case PersonaErrorCode.NOT_FOUND:
      return 404;
    case PersonaErrorCode.FORBIDDEN:
      return 403;
    case PersonaErrorCode.DUPLICATE_NAME:
      return 409;
    case PersonaErrorCode.CLONE_SOURCE_NOT_FOUND:
      return 404;
    case PersonaErrorCode.KEY_DERIVATION_FAILED:
      return 500;
    case PersonaErrorCode.VALIDATION_ERROR:
      return 400;
    default:
      return 500;
  }
}

export async function createPersona(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;

    const validation = validateCreatePersona(req.body);
    if (!validation.success) {
      res.status(400).json({
        error: PersonaErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: validation.errors,
      });
      return;
    }

    const persona = await personaService.createPersona(userId, validation.data);
    res.status(201).json(persona);
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}

export async function listPersonas(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;
    const personas = await personaService.listPersonas(userId);
    res.status(200).json({ personas, count: personas.length });
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}

export async function getActivePersona(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;
    const activePersona = await personaService.getActivePersona(userId);
    if (!activePersona) {
      res.status(200).json({ active: null });
      return;
    }
    res.status(200).json(activePersona);
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}

export async function getPersona(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;
    const { id } = req.params;

    const persona = await personaService.getPersona(userId, id);
    res.status(200).json(persona);
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}

export async function updatePersona(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;
    const { id } = req.params;

    const validation = validateUpdatePersona(req.body);
    if (!validation.success) {
      res.status(400).json({
        error: PersonaErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: validation.errors,
      });
      return;
    }

    const persona = await personaService.updatePersona(userId, id, validation.data);
    res.status(200).json(persona);
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}

export async function deletePersona(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;
    const { id } = req.params;

    await personaService.deletePersona(userId, id);
    res.status(204).send();
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}

export async function switchPersona(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;
    const { id } = req.params;

    const context = await personaService.switchPersona(userId, id);
    res.status(200).json(context);
  } catch (err) {
    if (err instanceof PersonaError) {
      res.status(mapPersonaErrorToStatus(err.code)).json({
        error: err.code,
        message: err.message,
      });
      return;
    }
    next(err);
  }
}