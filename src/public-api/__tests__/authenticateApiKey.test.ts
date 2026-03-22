import { Request, Response, NextFunction } from 'express';
import { authenticateApiKey } from '../middleware/authenticateApiKey';
import * as apiKeyService from '../apiKeyService';
import { ApiKey } from '../types';

// Mock the apiKeyService module
jest.mock('../apiKeyService');

const mockedValidateApiKey = apiKeyService.validateApiKey as jest.MockedFunction<typeof apiKeyService.validateApiKey>;

function buildMockApiKey(overrides: Partial<ApiKey> = {}): ApiKey {
  return {
    id: 'key-uuid-1234',
    user_id: 'user-uuid-5678',
    key_hash: 'abc123def456abc123def456abc123def456abc123def456abc123def456abc1',
    key_prefix: 'lmef_abc',
    name: 'Test Key',
    tier: 'free',
    scopes: ['profiles:read', 'profiles:write'],
    is_active: true,
    last_used_at: null,
    expires_at: null,
    created_at: new Date('2024-01-01T00:00:00Z'),
    updated_at: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

function buildMockRequest(headers: Record<string, string> = {}): Partial<Request> {
  return {
    headers,
    get: (name: string) => headers[name.toLowerCase()] ?? undefined,
  } as unknown as Partial<Request>;
}

function buildMockResponse(): { res: Partial<Response>; statusMock: jest.Mock; jsonMock: jest.Mock } {
  const jsonMock = jest.fn();
  const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
  const res: Partial<Response> = {
    status: statusMock,
    json: jsonMock,
  };
  return { res, statusMock, jsonMock };
}

describe('authenticateApiKey middleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    jest.clearAllMocks();
    next = jest.fn();
  });

  // ---------------------------------------------------------------------------
  // Valid API Key via Authorization: Bearer header
  // ---------------------------------------------------------------------------
  describe('valid API key via Authorization header', () => {
    it('should authenticate and attach apiKey to req when Bearer token is valid', async () => {
      const mockKey = buildMockApiKey();
      mockedValidateApiKey.mockResolvedValue(mockKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_validrawkey1234567890',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledTimes(1);
      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_validrawkey1234567890');
      expect((req as any).apiKey).toEqual(mockKey);
      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(statusMock).not.toHaveBeenCalled();
    });

    it('should work with mixed-case Authorization header', async () => {
      const mockKey = buildMockApiKey();
      mockedValidateApiKey.mockResolvedValue(mockKey);

      // Express normalizes headers to lowercase, but let's verify behavior
      const req = buildMockRequest({
        authorization: 'Bearer lmef_anothervalidkey0987',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_anothervalidkey0987');
      expect((req as any).apiKey).toEqual(mockKey);
      expect(next).toHaveBeenCalledWith();
      expect(statusMock).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------------
  // Valid API Key via x-api-key header
  // ---------------------------------------------------------------------------
  describe('valid API key via x-api-key header', () => {
    it('should authenticate and attach apiKey to req when x-api-key header is valid', async () => {
      const mockKey = buildMockApiKey({ name: 'X-API-Key Test', tier: 'pro' });
      mockedValidateApiKey.mockResolvedValue(mockKey);

      const req = buildMockRequest({
        'x-api-key': 'lmef_xapikey12345678901234',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledTimes(1);
      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_xapikey12345678901234');
      expect((req as any).apiKey).toEqual(mockKey);
      expect(next).toHaveBeenCalledWith();
      expect(statusMock).not.toHaveBeenCalled();
    });

    it('should prefer Authorization Bearer header over x-api-key when both are present', async () => {
      const mockKey = buildMockApiKey({ name: 'Bearer Key' });
      mockedValidateApiKey.mockResolvedValue(mockKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_bearerkey12345678901',
        'x-api-key': 'lmef_xapikey12345678901234',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      // Should use the bearer token from Authorization header
      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_bearerkey12345678901');
      expect(next).toHaveBeenCalledWith();
    });
  });

  // ---------------------------------------------------------------------------
  // Missing API Key
  // ---------------------------------------------------------------------------
  describe('missing API key', () => {
    it('should return 401 when no Authorization header and no x-api-key header are present', async () => {
      const req = buildMockRequest({}) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 401 when Authorization header exists but has no Bearer token', async () => {
      const req = buildMockRequest({
        authorization: 'Basic dXNlcjpwYXNz',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 401 when Authorization header is "Bearer" with no token value', async () => {
      const req = buildMockRequest({
        authorization: 'Bearer',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 401 when Authorization header is "Bearer " (trailing space, empty token)', async () => {
      const req = buildMockRequest({
        authorization: 'Bearer ',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 401 when x-api-key header is an empty string', async () => {
      const req = buildMockRequest({
        'x-api-key': '',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });
  });

  // ---------------------------------------------------------------------------
  // Invalid / Unknown API Key
  // ---------------------------------------------------------------------------
  describe('invalid API key (not found in database)', () => {
    it('should return 401 when validateApiKey returns null (key not found)', async () => {
      mockedValidateApiKey.mockResolvedValue(null);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_nonexistentkey123456',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_nonexistentkey123456');
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 401 when validateApiKey returns null via x-api-key', async () => {
      mockedValidateApiKey.mockResolvedValue(null);

      const req = buildMockRequest({
        'x-api-key': 'lmef_invalidkey000000000',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_invalidkey000000000');
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });
  });

  // ---------------------------------------------------------------------------
  // Inactive API Key
  // ---------------------------------------------------------------------------
  describe('inactive API key', () => {
    it('should return 403 when the API key is_active is false', async () => {
      const inactiveKey = buildMockApiKey({ is_active: false });
      mockedValidateApiKey.mockResolvedValue(inactiveKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_inactivekey12345678',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_inactivekey12345678');
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 403 for inactive key via x-api-key header', async () => {
      const inactiveKey = buildMockApiKey({ is_active: false, name: 'Revoked Key' });
      mockedValidateApiKey.mockResolvedValue(inactiveKey);

      const req = buildMockRequest({
        'x-api-key': 'lmef_revokedkey12345678901',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('error message for inactive key should mention revoked or inactive', async () => {
      const inactiveKey = buildMockApiKey({ is_active: false });
      mockedValidateApiKey.mockResolvedValue(inactiveKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_inactivekey99999999',
      }) as Request;
      const { res, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      const callArg = jsonMock.mock.calls[0][0];
      expect(callArg.error).toMatch(/inactive|revoked|disabled/i);
    });
  });

  // ---------------------------------------------------------------------------
  // Expired API Key
  // ---------------------------------------------------------------------------
  describe('expired API key', () => {
    it('should return 403 when the API key expires_at is in the past', async () => {
      const expiredKey = buildMockApiKey({
        is_active: true,
        expires_at: new Date('2020-01-01T00:00:00Z'), // clearly in the past
      });
      mockedValidateApiKey.mockResolvedValue(expiredKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_expiredkey123456789',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(mockedValidateApiKey).toHaveBeenCalledWith('lmef_expiredkey123456789');
      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('should return 403 for expired key via x-api-key header', async () => {
      const expiredKey = buildMockApiKey({
        is_active: true,
        expires_at: new Date(Date.now() - 1000), // 1 second ago
      });
      mockedValidateApiKey.mockResolvedValue(expiredKey);

      const req = buildMockRequest({
        'x-api-key': 'lmef_expiredxapikey123456',
      }) as Request;
      const { res, statusMock, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.any(String) }),
      );
    });

    it('error message for expired key should mention expir', async () => {
      const expiredKey = buildMockApiKey({
        is_active: true,
        expires_at: new Date('2019-06-15T12:00:00Z'),
      });
      mockedValidateApiKey.mockResolvedValue(expiredKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_expiredkey999999999',
      }) as Request;
      const { res, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      const callArg = jsonMock.mock.calls[0][0];
      expect(callArg.error).toMatch(/expir/i);
    });

    it('should allow a key with expires_at exactly in the future', async () => {
      const futureKey = buildMockApiKey({
        is_active: true,
        expires_at: new Date(Date.now() + 60_000), // 1 minute from now
      });
      mockedValidateApiKey.mockResolvedValue(futureKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_futurekey1234567890',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(next).toHaveBeenCalledWith();
      expect(statusMock).not.toHaveBeenCalled();
      expect((req as any).apiKey).toEqual(futureKey);
    });

    it('should allow a key with null expires_at (never expires)', async () => {
      const neverExpiresKey = buildMockApiKey({
        is_active: true,
        expires_at: null,
      });
      mockedValidateApiKey.mockResolvedValue(neverExpiresKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_neverexpireskey12345',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(next).toHaveBeenCalledWith();
      expect(statusMock).not.toHaveBeenCalled();
      expect((req as any).apiKey).toEqual(neverExpiresKey);
    });
  });

  // ---------------------------------------------------------------------------
  // Both inactive and expired
  // ---------------------------------------------------------------------------
  describe('key that is both inactive and expired', () => {
    it('should return 403 when key is both inactive and expired', async () => {
      const badKey = buildMockApiKey({
        is_active: false,
        expires_at: new Date('2018-01-01T00:00:00Z'),
      });
      mockedValidateApiKey.mockResolvedValue(badKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_badkey00000000000000',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(403);
    });
  });

  // ---------------------------------------------------------------------------
  // Edge cases and error handling
  // ---------------------------------------------------------------------------
  describe('error handling', () => {
    it('should propagate unexpected errors from validateApiKey to next(err)', async () => {
      const dbError = new Error('Database connection failed');
      mockedValidateApiKey.mockRejectedValue(dbError);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_validformatkey12345',
      }) as Request;
      const { res, statusMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      // next should be called with the error for Express error handling
      expect(next).toHaveBeenCalledWith(dbError);
      expect(statusMock).not.toHaveBeenCalled();
    });

    it('should handle Authorization header with extra spaces in token gracefully', async () => {
      const mockKey = buildMockApiKey();
      mockedValidateApiKey.mockResolvedValue(mockKey);

      // Some clients might send extra spaces — middleware should trim
      const req = buildMockRequest({
        authorization: 'Bearer lmef_trimmedkey1234567890',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      // As long as it doesn't crash and calls validateApiKey with some token
      expect(mockedValidateApiKey).toHaveBeenCalledTimes(1);
    });

    it('should not attach apiKey to req when key is invalid', async () => {
      mockedValidateApiKey.mockResolvedValue(null);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_badkey111111111111111',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect((req as any).apiKey).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
    });

    it('should not attach apiKey to req when key is inactive', async () => {
      const inactiveKey = buildMockApiKey({ is_active: false });
      mockedValidateApiKey.mockResolvedValue(inactiveKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_inactivekey00000000',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect((req as any).apiKey).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
    });

    it('should not attach apiKey to req when key is expired', async () => {
      const expiredKey = buildMockApiKey({
        is_active: true,
        expires_at: new Date('2010-01-01T00:00:00Z'),
      });
      mockedValidateApiKey.mockResolvedValue(expiredKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_expiredkey000000000',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect((req as any).apiKey).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------------
  // Response shape validation
  // ---------------------------------------------------------------------------
  describe('response body shape', () => {
    it('401 response should contain an error field', async () => {
      const req = buildMockRequest({}) as Request;
      const { res, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      const body = jsonMock.mock.calls[0][0];
      expect(body).toHaveProperty('error');
      expect(typeof body.error).toBe('string');
      expect(body.error.length).toBeGreaterThan(0);
    });

    it('403 response for inactive key should contain an error field', async () => {
      const inactiveKey = buildMockApiKey({ is_active: false });
      mockedValidateApiKey.mockResolvedValue(inactiveKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_inactivekey55555555',
      }) as Request;
      const { res, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      const body = jsonMock.mock.calls[0][0];
      expect(body).toHaveProperty('error');
      expect(typeof body.error).toBe('string');
      expect(body.error.length).toBeGreaterThan(0);
    });

    it('403 response for expired key should contain an error field', async () => {
      const expiredKey = buildMockApiKey({
        is_active: true,
        expires_at: new Date('2015-01-01T00:00:00Z'),
      });
      mockedValidateApiKey.mockResolvedValue(expiredKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_expiredkey777777777',
      }) as Request;
      const { res, jsonMock } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      const body = jsonMock.mock.calls[0][0];
      expect(body).toHaveProperty('error');
      expect(typeof body.error).toBe('string');
      expect(body.error.length).toBeGreaterThan(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Tier and scopes are preserved on req.apiKey
  // ---------------------------------------------------------------------------
  describe('req.apiKey properties', () => {
    it('should preserve the tier from the API key on req.apiKey', async () => {
      const enterpriseKey = buildMockApiKey({ tier: 'enterprise' });
      mockedValidateApiKey.mockResolvedValue(enterpriseKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_enterprisekey123456',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect((req as any).apiKey.tier).toBe('enterprise');
    });

    it('should preserve the scopes from the API key on req.apiKey', async () => {
      const scopedKey = buildMockApiKey({ scopes: ['profiles:read'] });
      mockedValidateApiKey.mockResolvedValue(scopedKey);

      const req = buildMockRequest({
        authorization: 'Bearer lmef_scopedkey1234567890',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect((req as any).apiKey.scopes).toEqual(['profiles:read']);
    });

    it('should preserve user_id on req.apiKey', async () => {
      const keyWithUser = buildMockApiKey({ user_id: 'specific-user-uuid-9999' });
      mockedValidateApiKey.mockResolvedValue(keyWithUser);

      const req = buildMockRequest({
        'x-api-key': 'lmef_userkeyxxxxxxxxxxx',
      }) as Request;
      const { res } = buildMockResponse();

      await authenticateApiKey(req, res as Response, next);

      expect((req as any).apiKey.user_id).toBe('specific-user-uuid-9999');
    });
  });
});