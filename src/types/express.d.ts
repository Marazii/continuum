declare global {
  namespace Express {
    interface Request {
      orgId?: string;
      enterpriseTier?: string;
    }
  }
}

export {};