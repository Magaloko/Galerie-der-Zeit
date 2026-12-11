import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth, requireAdminSession } from "@/lib/auth/config";
import { produkteListe, produktErstellen } from "@/lib/db/produkte";
import { katalogProdukte } from "@/lib/db/produkte-public";
import { ProduktCreateSchema, PaginierungSchema } from "@/lib/utils/validierung";
import { fehlendePflichtAttribute } from "@/lib/db/kategorie-attribute";
import { instagramPostAktualisieren, instagramPostByShortcode } from "@/lib/db/instagram-archive";
import { reestrProduktFinanzenAktualisieren } from "@/lib/db/reestr";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IG_SHORTCODE_RE = /instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i;

export const dynamic = "force-dynamic";

const ADMIN_ROLLEN = new Set(["admin", "superadmin"]);

// ---------------------------------------------------------------------------
// GET /api/produkte
//  - Ohne Admin-Auth: öffentliche Liste (nur veröffentlichte, ohne interne Felder)
//  - Mit Admin-Auth: vollständige Liste inkl. inaktiver + intener Felder
// ---------------------------------------------------------------------------
export async function GET(req: NextRequest) {
  try {
    const sp     = req.nextUrl.searchParams;
    const parsed = PaginierungSchema.safeParse(Object.fromEntries(sp));

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const session = await auth();
    const istAdmin = session && ADMIN_ROLLEN.has(session.user?.role ?? "");

    if (istAdmin) {
      const daten = await produkteListe(parsed.data);
      return NextResponse.json(daten);
    }

    // Public: nur whitelistede Felder, nur veröffentlicht + aktiv
    const data = await katalogProdukte({
      seite:      parsed.data.seite,
      limit:      parsed.data.limit,
      suche:      parsed.data.suche,
      kategorie:  parsed.data.kategorie,
      zustand:    parsed.data.zustand,
      sortierung: parsed.data.sortierung === "preis_asc"  ? "preis_asc"
                : parsed.data.sortierung === "preis_desc" ? "preis_desc"
                : parsed.data.sortierung === "name"       ? "name"
                : "neu",
    });
    const safe = {
      items: data.items.map(p => ({
        id:             p.id,
        name:           p.name,
        slug:           p.slug,
        preis:          p.preis,
        waehrung:       p.waehrung,
        originalpreis:  p.originalpreis,
        kategorie_name: p.kategorie_name,
        zustand:        p.zustand,
        featured:       p.featured,
        b2c_mode:       p.b2c_mode === "teaser" ? "teaser" : undefined,
        hauptbild_url:  p.hauptbild_url,
      })),
      gesamt: data.gesamt,
      seite:  data.seite,
      seiten: data.seiten,
    };
    return NextResponse.json(safe);
  } catch (err) {
    console.error("[API GET /produkte]", err);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// POST /api/produkte  – Produkt erstellen (nur Admin)
// ---------------------------------------------------------------------------
export async function POST(req: NextRequest) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Нет прав" }, { status: 403 });
  }

  try {
    const body   = await req.json();
    const parsed = ProduktCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validierungsfehler", details: parsed.error.flatten() },
        { status: 422 }
      );
    }

    // Kategorie-abhängige Pflichtattribute erzwingen (Phase 1b).
    const fehlend = await fehlendePflichtAttribute(parsed.data.kategorie_id, parsed.data.meta_attribute);
    if (fehlend.length > 0) {
      return NextResponse.json(
        { error: `Заполните обязательные свойства: ${fehlend.map(f => f.label).join(", ")}` },
        { status: 422 }
      );
    }

    const produkt = await produktErstellen(parsed.data, session.user.id);

    // Optional: bereits verkauften Artikel (z.B. Offline-/Instagram-Verkauf)
    // direkt für die Gewinn-/ROI-Auswertung in «Склад и финансы» als verkauft markieren.
    if (body?.bereits_verkauft === true) {
      await reestrProduktFinanzenAktualisieren(produkt.id, {
        verkauft: true,
        lagerbestand: 0,
        reestr_status: "yes",
      }).catch((err) => {
        console.warn("[API POST /produkte] bereits_verkauft Markierung fehlgeschlagen:", err);
      });
    }

    // Optional: ausgewählten Instagram-Post aus der Лента direkt mit dem neuen Produkt verknüpfen.
    // Falls nur eine URL eingefügt wurde, versuchen wir zusätzlich per Shortcode-Lookup zu verknüpfen.
    const igPostId = typeof body?.instagram_post_id === "string" ? body.instagram_post_id.trim() : "";
    if (igPostId && UUID_RE.test(igPostId)) {
      await instagramPostAktualisieren(igPostId, { produktId: produkt.id }).catch((err) => {
        console.warn("[API POST /produkte] Instagram-Post-Verknüpfung fehlgeschlagen:", err);
      });
    } else if (Array.isArray(parsed.data.instagram_urls) && parsed.data.instagram_urls.length > 0) {
      const m = IG_SHORTCODE_RE.exec(parsed.data.instagram_urls[0]);
      if (m?.[1]) {
        const existing = await instagramPostByShortcode(m[1]).catch(() => null);
        if (existing) {
          await instagramPostAktualisieren(existing.id, { produktId: produkt.id }).catch(() => {});
        }
      }
    }

    revalidatePath("/admin/produkte");
    revalidatePath("/admin/produkte/inventory");
    revalidatePath("/app/produkte");
    revalidatePath("/app/produkte/inventory");

    return NextResponse.json(produkt, { status: 201 });
  } catch (err) {
    console.error("[API POST /produkte]", err);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}
