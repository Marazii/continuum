tests/lmef/profileController.test.ts
import { Request, Response, NextFunction } from 'express';
import {
  createProfileHandler,
  getProfileHandler,
  updateProfileHandler,
  deleteProfileHandler,
  getProfileVersionsHandler,
} from '../../services/lmef/src/controllers/profileController';
import * as profileService from '../../services/lmef/src/services/profileService';
import { AppError } from '../../packages/shared/src/errors';

// ---------------------------------------------------------------------------
// Helpers / fixtures
// ---------------------------------------------------------------------------

const MOCK_USER_ID = 'user-uuid-1234';
const MOCK_PROFILE_ID = 'profile-uuid-5678';

const mockProfileResponse = {
  id: MOCK_PROFILE_ID,
  user_id: MOCK_USER_ID,
  profile_data: {
    factual_profile: { name: 'Alice' },
    reasoning_style: {},
    communication_profile: {},
    knowledge_graph: {},
    emotional_fingerprint: { mood: 'calm' },
    privacy_metadata: {},
  },
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
  current_version: 1,
};

const mockVersionListResponse = {
  profile_id: MOCK_PROFILE_ID,
  versions: [
    {
      version_number: 1,
      created_by: MOCK_USER_ID,
      created_at: '2024-01-01T00:00:00.000Z',
      change_summary: 'initial',
    },
  ],
};

function buildReq(overrides: Partial<Request> = {}): Partial<Request> {
  return {
    user: { id: MOCK_USER_ID, email: 'alice@example.com', role: 'user' } as any,
    params: {},
    body: {},
    ...overrides,
  };
}

function buildRes(): { res: Partial<Response>; json: jest.Mock; status: jest.Mock; sendStatus: jest.Mock; end: jest.Mock } {
  const json = jest.fn().mockReturnThis();
  const end = jest.fn().mockReturnThis();
  const sendStatus = jest.fn().mockReturnThis();
  const status = jest.fn().mockReturnValue({ json, end, sendStatus });
  const res: Partial<Response> = { json, status, sendStatus, end } as any;
  return { res, json, status, sendStatus, end };
}

function buildNext(): jest.Mock<void, [any?]> {
  return jest.fn();
}

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

jest.mock('../../services/lmef/src/services/profileService');

const mockCreateProfile = profileService.createProfile as jest.MockedFunction<typeof profileService.createProfile>;
const mockGetProfile = profileService.getProfile as jest.MockedFunction<typeof profileService.getProfile>;
const mockUpdateProfile = profileService.updateProfile as jest.MockedFunction<typeof profileService.updateProfile>;
const mockDeleteProfile = profileService.deleteProfile as jest.MockedFunction<typeof profileService.deleteProfile>;
const mockGetProfileVersions = profileService.getProfileVersions as jest.MockedFunction<typeof profileService.getProfileVersions>;

// ---------------------------------------------------------------------------
// createProfileHandler
// ---------------------------------------------------------------------------

describe('createProfileHandler', () => {
  const validBody = {
    profile_data: {
      factual_profile: {},
      reasoning_style: {},
      communication_profile: {},
      knowledge_graph: {},
      emotional_fingerprint: {},
      privacy_metadata: {},
    },
    change_summary: 'initial creation',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls profileService.createProfile with req.user.id and req.body, returns 201 + ProfileResponse', async () => {
    mockCreateProfile.mockResolvedValueOnce(mockProfileResponse);

    const req = buildReq({ body: validBody });
    const { res, status, json } = buildRes();
    const next = buildNext();

    await createProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockCreateProfile).toHaveBeenCalledTimes(1);
    expect(mockCreateProfile).toHaveBeenCalledWith(MOCK_USER_ID, validBody);
    expect(status).toHaveBeenCalledWith(201);
    expect(json).toHaveBeenCalledWith(mockProfileResponse);
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards errors to next when profileService.createProfile throws', async () => {
    const error = new AppError('Invalid LMEF profile: missing field', 400);
    mockCreateProfile.mockRejectedValueOnce(error);

    const req = buildReq({ body: validBody });
    const { res, status } = buildRes();
    const next = buildNext();

    await createProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
    expect(status).not.toHaveBeenCalled();
  });

  it('forwards generic errors to next', async () => {
    const error = new Error('unexpected db failure');
    mockCreateProfile.mockRejectedValueOnce(error);

    const req = buildReq({ body: validBody });
    const { res } = buildRes();
    const next = buildNext();

    await createProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('uses req.user.id as the userId argument', async () => {
    mockCreateProfile.mockResolvedValueOnce({ ...mockProfileResponse, user_id: 'other-user' });

    const req = buildReq({ body: validBody, user: { id: 'other-user', email: 'bob@example.com', role: 'user' } as any });
    const { res } = buildRes();
    const next = buildNext();

    await createProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockCreateProfile).toHaveBeenCalledWith('other-user', validBody);
  });
});

// ---------------------------------------------------------------------------
// getProfileHandler
// ---------------------------------------------------------------------------

describe('getProfileHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls profileService.getProfile with profileId and userId, returns 200 + ProfileResponse', async () => {
    mockGetProfile.mockResolvedValueOnce(mockProfileResponse);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res, status, json } = buildRes();
    const next = buildNext();

    await getProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockGetProfile).toHaveBeenCalledTimes(1);
    expect(mockGetProfile).toHaveBeenCalledWith(MOCK_PROFILE_ID, MOCK_USER_ID);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(mockProfileResponse);
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards 404 AppError to next when profile not found', async () => {
    const error = new AppError('Profile not found', 404);
    mockGetProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: 'nonexistent-id' } });
    const { res, status } = buildRes();
    const next = buildNext();

    await getProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
    expect(status).not.toHaveBeenCalled();
  });

  it('forwards 403 AppError to next when user does not own the profile', async () => {
    const error = new AppError('Forbidden', 403);
    mockGetProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res } = buildRes();
    const next = buildNext();

    await getProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('uses req.params.id as the profileId', async () => {
    mockGetProfile.mockResolvedValueOnce(mockProfileResponse);

    const specificId = 'specific-profile-id-9999';
    const req = buildReq({ params: { id: specificId } });
    const { res } = buildRes();
    const next = buildNext();

    await getProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockGetProfile).toHaveBeenCalledWith(specificId, MOCK_USER_ID);
  });
});

// ---------------------------------------------------------------------------
// updateProfileHandler
// ---------------------------------------------------------------------------

describe('updateProfileHandler', () => {
  const updateBody = {
    profile_data: {
      factual_profile: { name: 'Alice Updated' },
      reasoning_style: {},
      communication_profile: {},
      knowledge_graph: {},
      emotional_fingerprint: { mood: 'happy' },
      privacy_metadata: {},
    },
    change_summary: 'updated name',
  };

  const updatedProfileResponse = {
    ...mockProfileResponse,
    profile_data: updateBody.profile_data,
    updated_at: '2024-06-01T00:00:00.000Z',
    current_version: 2,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls profileService.updateProfile with profileId, userId, and body; returns 200 + ProfileResponse', async () => {
    mockUpdateProfile.mockResolvedValueOnce(updatedProfileResponse);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID }, body: updateBody });
    const { res, status, json } = buildRes();
    const next = buildNext();

    await updateProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile).toHaveBeenCalledWith(MOCK_PROFILE_ID, MOCK_USER_ID, updateBody);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(updatedProfileResponse);
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards 404 AppError when profile not found', async () => {
    const error = new AppError('Profile not found', 404);
    mockUpdateProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: 'missing-id' }, body: updateBody });
    const { res, status } = buildRes();
    const next = buildNext();

    await updateProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
    expect(status).not.toHaveBeenCalled();
  });

  it('forwards 403 AppError when user is not the owner', async () => {
    const error = new AppError('Forbidden', 403);
    mockUpdateProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID }, body: updateBody });
    const { res } = buildRes();
    const next = buildNext();

    await updateProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('forwards 400 AppError when profile data is invalid', async () => {
    const error = new AppError('Invalid LMEF profile: required field missing', 400);
    mockUpdateProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID }, body: { profile_data: {} } });
    const { res } = buildRes();
    const next = buildNext();

    await updateProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('increments current_version in response', async () => {
    const responseV3 = { ...updatedProfileResponse, current_version: 3 };
    mockUpdateProfile.mockResolvedValueOnce(responseV3);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID }, body: updateBody });
    const { res, json } = buildRes();
    const next = buildNext();

    await updateProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(json).toHaveBeenCalledWith(expect.objectContaining({ current_version: 3 }));
  });
});

// ---------------------------------------------------------------------------
// deleteProfileHandler
// ---------------------------------------------------------------------------

describe('deleteProfileHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls profileService.deleteProfile with profileId and userId, returns 204 no body', async () => {
    mockDeleteProfile.mockResolvedValueOnce(undefined);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res, status, sendStatus, json } = buildRes();
    const next = buildNext();

    await deleteProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockDeleteProfile).toHaveBeenCalledTimes(1);
    expect(mockDeleteProfile).toHaveBeenCalledWith(MOCK_PROFILE_ID, MOCK_USER_ID);
    expect(next).not.toHaveBeenCalled();

    // Either sendStatus(204) or status(204).end() is acceptable
    const called204ViaSendStatus = sendStatus.mock.calls.some(([code]) => code === 204);
    const called204ViaStatus = status.mock.calls.some(([code]) => code === 204);
    expect(called204ViaSendStatus || called204ViaStatus).toBe(true);

    // Should not return a JSON body
    expect(json).not.toHaveBeenCalled();
  });

  it('forwards 404 AppError when profile not found', async () => {
    const error = new AppError('Profile not found', 404);
    mockDeleteProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: 'ghost-id' } });
    const { res, sendStatus } = buildRes();
    const next = buildNext();

    await deleteProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
    expect(sendStatus).not.toHaveBeenCalled();
  });

  it('forwards 403 AppError when user does not own the profile', async () => {
    const error = new AppError('Forbidden', 403);
    mockDeleteProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res } = buildRes();
    const next = buildNext();

    await deleteProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('forwards generic errors to next', async () => {
    const error = new Error('db connection lost');
    mockDeleteProfile.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res } = buildRes();
    const next = buildNext();

    await deleteProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('uses req.params.id as the profileId', async () => {
    mockDeleteProfile.mockResolvedValueOnce(undefined);

    const specificId = 'delete-this-profile-id';
    const req = buildReq({ params: { id: specificId } });
    const { res } = buildRes();
    const next = buildNext();

    await deleteProfileHandler(req as Request, res as Response, next as NextFunction);

    expect(mockDeleteProfile).toHaveBeenCalledWith(specificId, MOCK_USER_ID);
  });
});

// ---------------------------------------------------------------------------
// getProfileVersionsHandler
// ---------------------------------------------------------------------------

describe('getProfileVersionsHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls profileService.getProfileVersions with profileId and userId, returns 200 + VersionListResponse', async () => {
    mockGetProfileVersions.mockResolvedValueOnce(mockVersionListResponse);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res, status, json } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    expect(mockGetProfileVersions).toHaveBeenCalledTimes(1);
    expect(mockGetProfileVersions).toHaveBeenCalledWith(MOCK_PROFILE_ID, MOCK_USER_ID);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(mockVersionListResponse);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns the correct VersionListResponse shape', async () => {
    const multiVersionResponse = {
      profile_id: MOCK_PROFILE_ID,
      versions: [
        {
          version_number: 1,
          created_by: MOCK_USER_ID,
          created_at: '2024-01-01T00:00:00.000Z',
          change_summary: 'created',
        },
        {
          version_number: 2,
          created_by: MOCK_USER_ID,
          created_at: '2024-03-01T00:00:00.000Z',
          change_summary: 'updated name',
        },
        {
          version_number: 3,
          created_by: MOCK_USER_ID,
          created_at: '2024-06-01T00:00:00.000Z',
          change_summary: null,
        },
      ],
    };

    mockGetProfileVersions.mockResolvedValueOnce(multiVersionResponse);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res, json } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        profile_id: MOCK_PROFILE_ID,
        versions: expect.arrayContaining([
          expect.objectContaining({ version_number: 1 }),
          expect.objectContaining({ version_number: 2 }),
          expect.objectContaining({ version_number: 3 }),
        ]),
      })
    );
  });

  it('forwards 404 AppError when profile not found', async () => {
    const error = new AppError('Profile not found', 404);
    mockGetProfileVersions.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: 'no-profile' } });
    const { res, status } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
    expect(status).not.toHaveBeenCalled();
  });

  it('forwards 403 AppError when user is not the owner', async () => {
    const error = new AppError('Forbidden', 403);
    mockGetProfileVersions.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('forwards generic errors to next', async () => {
    const error = new Error('query timeout');
    mockGetProfileVersions.mockRejectedValueOnce(error);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('does not include profile_data in the versions list', async () => {
    mockGetProfileVersions.mockResolvedValueOnce(mockVersionListResponse);

    const req = buildReq({ params: { id: MOCK_PROFILE_ID } });
    const { res, json } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    const callArg = json.mock.calls[0][0] as typeof mockVersionListResponse;
    callArg.versions.forEach((v: any) => {
      expect(v).not.toHaveProperty('profile_data');
    });
  });

  it('uses req.params.id as the profileId', async () => {
    mockGetProfileVersions.mockResolvedValueOnce({
      profile_id: 'another-id',
      versions: [],
    });

    const req = buildReq({ params: { id: 'another-id' } });
    const { res } = buildRes();
    const next = buildNext();

    await getProfileVersionsHandler(req as Request, res as Response, next as NextFunction);

    expect(mockGetProfileVersions).toHaveBeenCalledWith('another-id', MOCK_USER_ID);
  });
});

// ---------------------------------------------------------------------------
// Cross-cutting: req.user.id is always read correctly
// ---------------------------------------------------------------------------

describe('controller req.user.id extraction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('createProfileHandler passes req.user.id to service', async () => {
    mockCreateProfile.mockResolvedValueOnce(mockProfileResponse);
    const req = buildReq({ body: { profile_data: {} }, user: { id: 'user-aaa', email: 'a@b.com', role: 'user' } as any });
    const { res } = buildRes();
    await createProfileHandler(req as Request, res as Response, buildNext() as NextFunction);
    expect(mockCreateProfile).toHaveBeenCalledWith('user-aaa', expect.anything());
  });

  it('getProfileHandler passes req.user.id to service', async () => {
    mockGetProfile.mockResolvedValueOnce(mockProfileResponse);
    const req = buildReq({ params: { id: 'p1' }, user: { id: 'user-bbb', email: 'b@c.com', role: 'user' } as any });
    const { res } = buildRes();
    await getProfileHandler(req as Request, res as Response, buildNext() as NextFunction);
    expect(mockGetProfile).toHaveBeenCalledWith('p1', 'user-bbb');
  });

  it('updateProfileHandler passes req.user.id to service', async () => {
    mockUpdateProfile.mockResolvedValueOnce(mockProfileResponse);
    const req = buildReq({ params: { id: 'p2' }, body: { profile_data: {} }, user: { id: 'user-ccc', email: 'c@d.com', role: 'user' } as any });
    const { res } = buildRes();
    await updateProfileHandler(req as Request, res as Response, buildNext() as NextFunction);
    expect(mockUpdateProfile).toHaveBeenCalledWith('p2', 'user-ccc', expect.anything());
  });

  it('deleteProfileHandler passes req.user.id to service', async () => {
    mockDeleteProfile.mockResolvedValueOnce(undefined);
    const req = buildReq({ params: { id: 'p3' }, user: { id: 'user-ddd', email: 'd@e.com', role: 'user' } as any });
    const { res } = buildRes();
    await deleteProfileHandler(req as Request, res as Response, buildNext() as NextFunction);
    expect(mockDeleteProfile).toHaveBeenCalledWith('p3', 'user-ddd');
  });

  it('getProfileVersionsHandler passes req.user.id to service', async () => {
    mockGetProfileVersions.mockResolvedValueOnce({ profile_id: 'p4', versions: [] });
    const req = buildReq({ params: { id: 'p4' }, user: { id: 'user-eee', email: 'e@f.com', role: 'user' } as any });
    const { res } = buildRes();
    await getProfileVersionsHandler(req as Request, res as Response, buildNext() as NextFunction);
    expect(mockGetProfileVersions).toHaveBeenCalledWith('p4', 'user-eee');
  });
});