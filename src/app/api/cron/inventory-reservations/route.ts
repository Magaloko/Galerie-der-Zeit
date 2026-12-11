import { NextRequest, NextResponse } from "next/server";
import { cronGuard } from "@/lib/auth/cron-guard";
import { inventoryReservationsAblaufen } from "@/lib/db/orders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Gibt abgelaufene Inventory-Reservations ausschließlich für öffentliche,
 * idempotente, providerfreie und unbezahlte Pending Orders frei.
 * Empfohlen: jede Minute via Coolify Task.
 */
export async function GET(req: NextRequest) {
  const unauth = cronGuard(req);
  if (unauth) return unauth;

  const rawLimit = Number(new URL(req.url).searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(Math.floor(rawLimit), 200))
    : 50;
  try {
    const summary = await inventoryReservationsAblaufen(limit);
    const ok = summary.failed.length === 0;

    return NextResponse.json(
      { ok, ...summary },
      { status: ok ? 200 : 503 },
    );
  } catch (error) {
    console.error("[/api/cron/inventory-reservations]", error);
    return NextResponse.json(
      { ok: false, error: "Expiry-Service fehlgeschlagen" },
      { status: 503 },
    );
  }
}
