import { NextRequest, NextResponse } from "next/server";
import { wishlistIdentityToken } from "@/lib/wishlist-identity";
import { sameOriginMutation } from "@/lib/security/request-origin";
import {
  wunschlisteProdukte,
  wunschlisteHinzufuegen,
  wunschlisteEntfernen,
  wunschlisteIds,
} from "@/lib/db/wunschliste";

export const dynamic = "force-dynamic";

/** GET – Wunschliste laden */
export async function GET() {
  try {
    const { isFeatureEnabled } = await import("@/lib/db/feature-flags");
    const token   = await wishlistIdentityToken();
    const [produkteRaw, ids, kaufenAktiv] = await Promise.all([
      wunschlisteProdukte(token),
      wunschlisteIds(token),
      isFeatureEnabled("kaufen_aktiv").catch(() => true),
    ]);

    // Schaufenster-Modus: exakten Bestand NICHT an den Client geben — auf
    // binär maskieren (0/1). Im Shop-Modus bleibt der echte Wert (für max_menge).
    const produkte = kaufenAktiv
      ? produkteRaw
      : produkteRaw.map(p => ({ ...p, lagerbestand: p.lagerbestand > 0 ? 1 : 0 }));

    return NextResponse.json({ produkte, ids, kaufenAktiv });
  } catch (err) {
    console.error("[API GET /wunschliste]", err);
    return NextResponse.json({ produkte: [], ids: [], kaufenAktiv: true });
  }
}

/** POST – Produkt hinzufügen */
export async function POST(req: NextRequest) {
  if (!sameOriginMutation(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const { produkt_id } = await req.json();
    if (!produkt_id) return NextResponse.json({ error: "produkt_id fehlt" }, { status: 400 });
    const token = await wishlistIdentityToken();
    const added = await wunschlisteHinzufuegen(token, produkt_id);
    const ids = await wunschlisteIds(token);
    return NextResponse.json({ ok: true, ids, added });
  } catch (err) {
    console.error("[API POST /wunschliste]", err);
    return NextResponse.json({ error: "Fehler" }, { status: 500 });
  }
}

/** DELETE – Produkt entfernen */
export async function DELETE(req: NextRequest) {
  if (!sameOriginMutation(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const { produkt_id } = await req.json();
    if (!produkt_id) return NextResponse.json({ error: "produkt_id fehlt" }, { status: 400 });
    const token = await wishlistIdentityToken();
    await wunschlisteEntfernen(token, produkt_id);
    const ids = await wunschlisteIds(token);
    return NextResponse.json({ ok: true, ids });
  } catch (err) {
    console.error("[API DELETE /wunschliste]", err);
    return NextResponse.json({ error: "Fehler" }, { status: 500 });
  }
}
