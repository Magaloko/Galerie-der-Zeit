import { NextRequest, NextResponse } from 'next/server';
import { cronGuard } from '@/lib/auth/cron-guard';
import { processPendingShippingNotifications } from '@/lib/shipping/notifications';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const unauthorized = cronGuard(req);
  if (unauthorized) return unauthorized;
  try {
    const result = await processPendingShippingNotifications();
    return NextResponse.json({ ok: result.failed === 0 && result.uncertain === 0, ...result });
  } catch {
    return NextResponse.json({ ok: false, error: 'Shipping notification worker unavailable' }, { status: 503 });
  }
}
