import { NextRequest, NextResponse } from 'next/server';
import { getReferralByCode } from '../../../lib/referrals';

export async function GET(
  request: NextRequest,
  { params }: { params: { code: string } }
): Promise<NextResponse> {
  const { code } = params;

  if (!code || typeof code !== 'string' || code.length > 16) {
    return NextResponse.json({ error: 'Invalid referral code' }, { status: 400 });
  }

  try {
    const referral = await getReferralByCode(code);

    if (!referral) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // Return only non-PII fields
    return NextResponse.json(
      {
        referral: {
          code: referral.code,
          status: referral.status,
          referrerCreditAmountCents: referral.referrerCreditAmountCents,
          refereeCreditAmountCents: referral.refereeCreditAmountCents,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('[GET /api/referrals/:code] Error looking up referral:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}