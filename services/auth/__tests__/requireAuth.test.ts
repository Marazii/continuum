import { Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { TokenService } from '../services/TokenService';
import { JWTPayload } from '../models/User';

// Mock the TokenService
jest.mock('../services/TokenService');

const MockedTokenService = TokenService as jest.Mocked<typeof TokenService>;

describe('requireAuth middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: jest.MockedFunction<NextFunction>;

  const validPayload: JWTPayload = {
    sub: 'user-uuid-1234',
    email: 'test@example.com',
    tier: 'free',
    iat: Math.floor(Date.now() / 1000) - 60,
    exp: Math.floor(Date.now() / 1000) + 900,
    jti: 'jwt-id-5678',
  };

  beforeEach(() => {
    mockRequest = {
      headers: {},
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
    jest.clearAllMocks();
  });

  describe('valid token', () => {
    it('should call next() and attach user payload to request when token is valid', () => {
      const token = 'valid.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockReturnValue(validPayload);

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).toHaveBeenCalledWith();
      expect((mockRequest as any).user).toEqual(validPayload);
      expect(mockResponse.status).not.toHaveBeenCalled();
      expect(mockResponse.json).not.toHaveBeenCalled();
    });

    it('should extract token correctly from Bearer scheme (case-sensitive)', () => {
      const token = 'another.valid.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockReturnValue({
        ...validPayload,
        sub: 'another-user-id',
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should attach full payload including sub, email, tier, jti to request.user', () => {
      const token = 'full.payload.token';
      const fullPayload: JWTPayload = {
        sub: 'uuid-pro-user',
        email: 'pro@example.com',
        tier: 'pro',
        iat: Math.floor(Date.now() / 1000) - 30,
        exp: Math.floor(Date.now() / 1000) + 870,
        jti: 'unique-jti-abc',
      };

      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockReturnValue(fullPayload);

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect((mockRequest as any).user).toMatchObject({
        sub: 'uuid-pro-user',
        email: 'pro@example.com',
        tier: 'pro',
        jti: 'unique-jti-abc',
      });
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('missing token', () => {
    it('should return 401 when Authorization header is absent', () => {
      mockRequest.headers = {};

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).not.toHaveBeenCalled();
      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String),
        }),
      );
    });

    it('should return 401 when Authorization header is an empty string', () => {
      mockRequest.headers = {
        authorization: '',
      };

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).not.toHaveBeenCalled();
      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String),
        }),
      );
    });

    it('should return 401 when Authorization header does not start with Bearer', () => {
      mockRequest.headers = {
        authorization: 'Basic dXNlcjpwYXNz',
      };

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).not.toHaveBeenCalled();
      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String),
        }),
      );
    });

    it('should return 401 when Authorization header is "Bearer" with no token', () => {
      mockRequest.headers = {
        authorization: 'Bearer ',
      };

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
    });

    it('should return 401 when Authorization header is just "Bearer" without space', () => {
      mockRequest.headers = {
        authorization: 'Bearer',
      };

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
    });

    it('should include a descriptive error message indicating missing or invalid token', () => {
      mockRequest.headers = {};

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      const jsonCall = (mockResponse.json as jest.Mock).mock.calls[0][0];
      expect(typeof jsonCall.error).toBe('string');
      expect(jsonCall.error.length).toBeGreaterThan(0);
    });
  });

  describe('expired token', () => {
    it('should return 401 when token is expired', () => {
      const token = 'expired.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      const expiredError = new Error('jwt expired');
      expiredError.name = 'TokenExpiredError';
      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        throw expiredError;
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String),
        }),
      );
    });

    it('should return 401 when token signature is invalid', () => {
      const token = 'tampered.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      const invalidSignatureError = new Error('invalid signature');
      invalidSignatureError.name = 'JsonWebTokenError';
      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        throw invalidSignatureError;
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).toHaveBeenCalledWith(token);
      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String),
        }),
      );
    });

    it('should return 401 when token is malformed', () => {
      const token = 'not.a.real.jwt.at.all';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      const malformedError = new Error('jwt malformed');
      malformedError.name = 'JsonWebTokenError';
      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        throw malformedError;
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
    });

    it('should not attach user to request when token verification fails', () => {
      const token = 'invalid.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect((mockRequest as any).user).toBeUndefined();
    });

    it('should return 401 (not 403 or 500) for expired tokens', () => {
      const token = 'expired.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        const err = new Error('jwt expired');
        err.name = 'TokenExpiredError';
        throw err;
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.status).not.toHaveBeenCalledWith(403);
      expect(mockResponse.status).not.toHaveBeenCalledWith(500);
    });

    it('should include an error message for expired tokens', () => {
      const token = 'expired.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        const err = new Error('jwt expired');
        err.name = 'TokenExpiredError';
        throw err;
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      const jsonCall = (mockResponse.json as jest.Mock).mock.calls[0][0];
      expect(typeof jsonCall.error).toBe('string');
      expect(jsonCall.error.length).toBeGreaterThan(0);
    });

    it('should handle AuthError thrown by TokenService', () => {
      const token = 'some.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      const authError = new Error('Token expired or invalid');
      (authError as any).code = 'TOKEN_EXPIRED';
      (authError as any).statusCode = 401;
      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        throw authError;
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
    });
  });

  describe('edge cases', () => {
    it('should not modify other request properties when attaching user', () => {
      const token = 'valid.jwt.token';
      (mockRequest as any).body = { data: 'test' };
      (mockRequest as any).params = { id: '123' };
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockReturnValue(validPayload);

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect((mockRequest as any).body).toEqual({ data: 'test' });
      expect((mockRequest as any).params).toEqual({ id: '123' });
    });

    it('should handle unexpected errors from TokenService gracefully', () => {
      const token = 'valid.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockImplementation(() => {
        throw new Error('Unexpected internal error');
      });

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(mockNext).not.toHaveBeenCalledWith();
      expect(mockResponse.status).toHaveBeenCalledWith(401);
    });

    it('should be called only once per request', () => {
      const token = 'valid.jwt.token';
      mockRequest.headers = {
        authorization: `Bearer ${token}`,
      };

      MockedTokenService.verifyAccessToken.mockReturnValue(validPayload);

      requireAuth(
        mockRequest as Request,
        mockResponse as Response,
        mockNext,
      );

      expect(MockedTokenService.verifyAccessToken).toHaveBeenCalledTimes(1);
      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});