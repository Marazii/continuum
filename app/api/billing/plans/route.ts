import { NextResponse } from 'next/server';
import { PLANS } from '@/app/lib/plans';

export async function GET() {
  return NextResponse.json({ plans: PLANS }, { status: 200 });
}