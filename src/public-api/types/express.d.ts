import { ApiKey } from '../types';

declare global {
  namespace Express {
    interface Request {
      apiKey: ApiKey;
    }
  }
}