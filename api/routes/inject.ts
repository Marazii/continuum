import { Router, Request, Response, NextFunction } from 'express';
import { geminiInjectRouter } from './inject/gemini.route';

// Import the existing Claude router (assumed to already exist)
let claudeInjectRouter: Router;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  claudeInjectRouter = require('./inject/claude.route').claudeInjectRouter;
} catch {
  // Fallback: if claude router is defined inline in this file historically,
  // create a stub router to avoid breaking the mount
  claudeInjectRouter = Router();
}

export const injectRouter = Router();

// Mount Claude injection endpoint at /claude
injectRouter.use('/claude', claudeInjectRouter);

// Mount Gemini injection endpoint at /gemini
injectRouter.use('/gemini', geminiInjectRouter);

export default injectRouter;