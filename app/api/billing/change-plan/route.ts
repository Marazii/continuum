app/api/billing/change-plan/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/app/lib/auth';
import * as billing from '@/app/lib/billing';
import { PLANS } from '@/app/lib/plans';
import { SubscriptionTier } from '@/app/types/referral';

export async function POST(request: NextRequest): Promise<NextResponse> {
  // Authenticate the request
  let userId: string;
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    userId = user.id;
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Parse and validate request body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const { planId } = body as Record<string, unknown>;

  if (!planId || typeof planId !== 'string') {
    return NextResponse.json({ error: 'planId is required and must be a string' }, { status: 400 });
  }

  // Validate that planId corresponds to a known stripePriceId
  const validPlan = PLANS.find(
    (plan) => plan.stripePriceId === planId || plan.id === planId
  );

  if (!validPlan) {
    return NextResponse.json(
      { error: `Invalid planId: ${planId}. Must be one of the valid plan identifiers.` },
      { status: 400 }
    );
  }

  // Free plan does not have a Stripe price ID — handle downgrade/cancellation separately
  if (validPlan.tier === 'free') {
    return NextResponse.json(
      { error: 'To cancel your subscription, please use the billing portal.' },
      { status: 400 }
    );
  }

  // Resolve the actual Stripe price ID to pass to billing service
  const stripePriceId = validPlan.stripePriceId;
  if (!stripePriceId) {
    return NextResponse.json(
      { error: 'Plan is not available for purchase at this time.' },
      { status: 400 }
    );
  }

  // Call billing service to change the plan
  try {
    await billing.changePlan(userId, stripePriceId);

    const newTier: SubscriptionTier = validPlan.tier;

    return NextResponse.json(
      { success: true, newTier },
      { status: 200 }
    );
  } catch (err: unknown) {
    console.error('[change-plan] billing.changePlan error:', err);

    if (err instanceof Error) {
      // Surface known billing errors as 400
      const billingErrorMessages = [
        'already on this plan',
        'invalid plan',
        'subscription not found',
        'payment method required',
        'card declined',
      ];

      const isClientError = billingErrorMessages.some((msg) =>
        err.message.toLowerCase().includes(msg)
      );

      if (isClientError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }

      return NextResponse.json(
        { error: 'Failed to change subscription plan. Please try again.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    );
  }
}