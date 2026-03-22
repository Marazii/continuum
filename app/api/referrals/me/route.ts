import { NextRequest, NextResponse } from 'next/server';
import { getOrCreateReferralForUser, getReferralStats } from '../../../lib/referrals';
import { getUserFromRequest } from '../../../lib/auth';

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    const [referral, stats] = await Promise.all([
      getOrCreateReferralForUser(user.id, baseUrl),
      getReferralStats(user.id),
    ]);

    return NextResponse.json(
      {
        referral,
        stats,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error('[GET /api/referrals/me] Error:', error);

    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}