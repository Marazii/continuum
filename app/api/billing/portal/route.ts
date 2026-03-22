app/api/billing/portal/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createPortalSession } from '@/app/lib/billing';
import { getUserFromRequest } from '@/app/lib/auth';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = await createPortalSession(user.id);

    return NextResponse.json({ url }, { status: 200 });
  } catch (error: unknown) {
    console.error('[billing/portal] Error creating portal session:', error);

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { error: 'Failed to create billing portal session' },
      { status: 500 }
    );
  }
}