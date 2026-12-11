import { TelegramAuthGate } from "../auth-gate";
import { instagramPostsPublicPage, instagramKategorienPublic, instagramStoriesPublic } from "@/lib/db/instagram-archive";
import { InstagramArchiveClient } from "./instagram-archive-client";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:  "Instagram Feed · Galerie der Zeit",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/instagram — Удобный Instagram внутри Mini App («Лента»).
 *
 * Поддерживает URL-фильтры:
 *   - ?kat=<slug>             → 2-уровневые категории сверху
 *   - ?typ=reel|p|story       → Reels / Посты / Сторис
 *   - ?q=<suche>              → поиск (название, категория, бренд, товар)
 *   - ?available=1            → только с товаром в наличии
 *   - ?limit=<n>              → пагинация «Показать ещё»
 * ────────────────────────────────────────────────────────────────────────── */
export default async function TgInstagramArchivePage({
  searchParams,
}: {
  searchParams: Promise<{ kat?: string; typ?: string; q?: string; available?: string; limit?: string }>;
}) {
  const sp = await searchParams;
  const kat = (sp.kat ?? "").trim() || undefined;
  const typ = sp.typ === "reel" || sp.typ === "p" || sp.typ === "story" ? sp.typ : undefined;
  const suche = (sp.q ?? "").trim() || undefined;
  const nurVerfuegbar = sp.available === "1";
  const parsedLimit = Number.parseInt(sp.limit ?? "", 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > PAGE_SIZE
    ? Math.min(100, parsedLimit)
    : PAGE_SIZE;

  const [page, kategorien, stories] = await Promise.all([
    instagramPostsPublicPage({ kategorie: kat, typ, suche, nurVerfuegbar, limit }).catch(() => ({
      items: [],
      gesamt: 0,
      hatMehr: false,
      typCounts: { alle: 0, reel: 0, p: 0, story: 0 },
      verfuegbarAnzahl: 0,
    })),
    instagramKategorienPublic().catch(() => []),
    instagramStoriesPublic(kat).catch(() => []),
  ]);

  const mapPost = (p: (typeof page.items)[number]) => ({
    id:               p.id,
    permalink:        p.permalink,
    shortcode:        p.shortcode,
    typ:              p.typ,
    titel:            p.titel,
    kategorie_name:   p.kategorie_name ?? null,
    brand_name:       p.brand_name ?? null,
    produkt_slug:     p.produkt_slug ?? null,
    produkt_name:     p.produkt_name ?? null,
    produkt_preis:    p.produkt_preis ?? null,
    produkt_waehrung: p.produkt_waehrung ?? null,
    bild_url:         p.thumbnail_url ?? p.produkt_bild_url ?? null,
  });

  return (
    <TelegramAuthGate optional>
      <InstagramArchiveClient
        posts={page.items.map(mapPost)}
        stories={stories.map(mapPost)}
        kategorien={kategorien.map(k => ({ id: k.id, slug: k.slug, name: k.name, anzahl: k.anzahl ?? 0 }))}
        aktiveKategorie={kat ?? ""}
        aktiverTyp={typ ?? ""}
        suche={suche ?? ""}
        nurVerfuegbar={nurVerfuegbar}
        gesamt={page.gesamt}
        hatMehr={page.hatMehr}
        limit={limit}
        typCounts={page.typCounts}
        verfuegbarAnzahl={page.verfuegbarAnzahl}
      />
    </TelegramAuthGate>
  );
}
