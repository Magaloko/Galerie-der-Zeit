import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/auth/cron-guard";
import { offenePaidEffectOrderIds } from "@/lib/db/paid-effects";
import { orderPaidFinalisieren } from "@/lib/payment/paid-effects";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Retry-Worker für transaktional eingereihte Paid-Effekte.
 * Empfohlen: jede Minute via Coolify Scheduled Task aufrufen.
 */
export async function GET(req: NextRequest) {
  const unauth = cronGuard(req);
  if (unauth) return unauth;

  const orderIds = await offenePaidEffectOrderIds(50);
  const failed: Array<{ orderId: string; error: string }> = [];
  let completed = 0;

  for (const orderId of orderIds) {
    try {
      await orderPaidFinalisieren(orderId);
      completed += 1;
    } catch (err) {
      failed.push({
        orderId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return NextResponse.json({
    ok: failed.length === 0,
    candidates: orderIds.length,
    completed,
    failed,
  }, { status: failed.length === 0 ? 200 : 503 });
}
