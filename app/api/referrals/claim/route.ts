import { NextRequest, NextResponse } from 'next/server';
import { claimReferral } from '@/app/lib/referrals';
import { getUserFromRequest } from '@/app/api/auth/session';

export async function POST(req: NextRequest): Promise<NextResponse> {
  // Authenticate the request
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { code } = body as Record<string, unknown>;

  // Validate code field
  if (!code) {
    return NextResponse.json({ error: 'code is required' }, { status: 400 });
  }

  if (typeof code !== 'string') {
    return NextResponse.json({ error: 'code must be a string' }, { status: 400 });
  }

  const trimmedCode = code.trim();

  if (trimmedCode.length === 0) {
    return NextResponse.json({ error: 'code must not be empty' }, { status: 400 });
  }

  if (trimmedCode.length > 16) {
    return NextResponse.json({ error: 'code must be at most 16 characters' }, { status: 400 });
  }

  // Attempt to claim the referral
  const result = await claimReferral(trimmedCode, user.id);

  if (!result.success) {
    return NextResponse.json({ error: result.error ?? 'Failed to claim referral' }, { status: 400 });
  }

  const creditAmountCents = result.referral?.refereeCreditAmountCents ?? 500;

  return NextResponse.json(
    {
      success: true,
      creditAmountCents,
    },
    { status: 200 }
  );
}