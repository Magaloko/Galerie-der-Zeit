import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { loyaltySettingsLaden, loyaltySettingsSpeichern } from "@/lib/db/loyalty";
import { z } from "zod";

const Schema = z.object({
  points_per_eur_cent:      z.number().int().min(0),
  points_value_cents:       z.number().int().min(1),
  min_points_redeem:        z.number().int().min(0),
  max_redeem_percent:       z.number().int().min(1).max(100),
  level_silver_threshold:   z.number().int().min(0),
  level_gold_threshold:     z.number().int().min(0),
  level_platinum_threshold: z.number().int().min(0),
});

export async function GET() {
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await loyaltySettingsLaden());
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Ungültige Eingabe" }, { status: 400 });
  }

  try {
    await loyaltySettingsSpeichern(parsed.data);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[POST /api/admin/loyalty/settings]", err);
    return NextResponse.json({ ok: false, error: "DB-Fehler" }, { status: 500 });
  }
}
