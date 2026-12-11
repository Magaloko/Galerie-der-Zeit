import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { customerById } from "@/lib/db/customers";
import { loyaltyPunkteManuellAnpassen, LoyaltyBalanceError } from "@/lib/db/loyalty";
import { z } from "zod";

const GetSchema = z.object({
  id: z.string().uuid(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const parsed = GetSchema.safeParse({ id: searchParams.get("id") });
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });
  }

  const customer = await customerById(parsed.data.id);
  if (!customer) {
    return NextResponse.json({ error: "Kunde nicht gefunden" }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    customer: {
      id: customer.id,
      name: `${customer.vorname ?? ""} ${customer.nachname ?? ""}`.trim() || customer.email || "Unbekannt",
      email: customer.email ?? "",
      level: customer.loyalty_level ?? "silver",
      points: customer.loyalty_points ?? 0,
    },
  });
}

const PostSchema = z.object({
  customer_id: z.string().uuid(),
  delta:       z.number().int(),
  reason:      z.string().min(1),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = PostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Eingabe" }, { status: 400 });
  }

  const { customer_id, delta, reason } = parsed.data;

  // Für negative Deltas simulieren wir eine Einlösung über die existierende Funktion;
  // positive Deltas = manuelle Gutschrift.
  try {
    if (delta !== 0) {
      await loyaltyPunkteManuellAnpassen({
        customerId: customer_id,
        pointsChange: delta,
        description: reason,
        adminId: session.user.id,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[POST /api/admin/loyalty/adjust]", err);
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Fehler" }, { status: err instanceof LoyaltyBalanceError ? 409 : 500 });
  }
}
