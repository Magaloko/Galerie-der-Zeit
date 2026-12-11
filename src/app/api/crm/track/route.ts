import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { eventLoggen } from "@/lib/db/crm";
import { validateTrackingEvent } from "@/lib/tracking";
import { rateLimitPruefen, getClientIp, tooManyRequestsResponse } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

/** Event-Tracking-Endpunkt (anonyme + Customer-Events) */
export async function POST(req: NextRequest) {
  // Rate-Limit: 100 Events / Min / IP (Spam-Schutz). IP wird nur fuer das
  // kurzfristige Limit genutzt und nicht im CRM-Event gespeichert.
  const ip = getClientIp(req);
  const rl = rateLimitPruefen(`crm-track:${ip}`, 100, 60 * 1000);
  if (!rl.erlaubt) return tooManyRequestsResponse(rl);

  try {
    const body = await req.json();
    const parsed = validateTrackingEvent(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ungültiges Event" }, { status: 400 });
    }

    const session = await auth();
    const customer_id    = session?.user?.role === "customer" ? session.user.id    : undefined;
    const customer_email = session?.user?.role === "customer" ? (session.user.email ?? undefined) : undefined;

    try {
      await eventLoggen({
        customer_id,
        customer_email,
        typ:    parsed.data.typ,
        daten:  parsed.data.daten,
        quelle: parsed.data.daten?.channel ?? "web",
      });
    } catch (err) {
      console.error("[CRM Track] eventLoggen fehlgeschlagen", err);
      return NextResponse.json({ ok: true, tracked: false });
    }

    return NextResponse.json({ ok: true, tracked: true });
  } catch (err) {
    console.error("[CRM Track]", err);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}