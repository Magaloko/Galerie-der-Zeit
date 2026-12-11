import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, MessageCircle, ExternalLink, Film, Image as ImageIcon, Tv } from "lucide-react";
import { InstagramIcon } from "@/components/produkte/instagram-icon";
import { oeffentlichesProduktBySlug, aehnlicheProdukte, naechstesOeffentlichesProdukt } from "@/lib/db/produkte-public";
import { instagramPostsFuerProdukt } from "@/lib/db/instagram-archive";
import { TelegramAuthGate } from "../../auth-gate";
import { ProductMiniClient } from "./product-client";
import { ProductTheme } from "../../product-theme";
import { ImageGallery } from "@/components/produkte/image-gallery";
import { ProductLocationNote } from "@/components/produkte/product-location";
import { ProductDeliveryNote } from "@/components/produkte/product-delivery-note";
import { HeartToggle } from "../../heart-toggle";
import { ProduktStory } from "@/components/produkte/produkt-story";
import { maskBestandListe } from "@/lib/utils/showcase-mask";
import { formatPreis } from "@/lib/utils/preis";
import { i18nOr } from "@/lib/utils/i18n-text";
import { getLocale } from "@/i18n";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Galerie der Zeit · Piece",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/produkt/[slug] — Mini-App Produkt-Detail
 *
 * Server lädt Produkt + Locale. Client kümmert sich um Telegram-MainButton:
 * `tg.MainButton.setText("В корзину") + show()` statt eines eigenen
 * Buttons im UI — Telegram-Convention für klare Hauptaktion.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function TelegramProduktPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { isFeatureEnabled } = await import("@/lib/db/feature-flags");
  const [produkt, locale, kaufenAktiv] = await Promise.all([
    oeffentlichesProduktBySlug(slug),
    getLocale(),
    isFeatureEnabled("kaufen_aktiv").catch(() => true),
  ]);
  if (!produkt) notFound();
  const [igPosts, nextProduct] = await Promise.all([
    instagramPostsFuerProdukt(produkt.id).catch(() => []),
    naechstesOeffentlichesProdukt(produkt.id).catch(() => null),
  ]);

  const name      = i18nOr(produkt.name_i18n,             locale, produkt.name);
  const kurz      = i18nOr(produkt.kurzbeschreibung_i18n, locale, produkt.kurzbeschreibung);
  const reserviert = !!produkt.reserviert_bis && new Date(produkt.reserviert_bis) > new Date() && !produkt.verkauft;
  const waehrung  = (produkt.waehrung as "KZT"|"EUR"|"USD"|"RUB") ?? "USD";

  const galleryUrls = [...new Set([produkt.hauptbild_url, ...(produkt.bilder ?? []).map(b => b.url), produkt.rueckbild_url].filter((url): url is string => !!url))];
  const galerie = galleryUrls.map((url, i) => {
    const stored = produkt.bilder?.find(b => b.url === url);
    return { id: stored?.id ?? `photo-${i}`, url, url_thumb: stored?.url_thumb ?? null, url_medium: stored?.url_medium ?? null, url_large: stored?.url_large ?? null, alt_text: stored?.alt_text ?? `${name} — photo ${i + 1}` };
  });
  const inquiryOnly = produkt.b2c_mode === "teaser";
  const inquiryHref = produkt.verkauft
    ? `/tg/kontakt?produkt=${produkt.id}&slug=${produkt.slug}&name=${encodeURIComponent(name)}&intent=find_similar`
    : `/tg/kontakt?produkt=${produkt.id}&slug=${produkt.slug}&name=${encodeURIComponent(name)}`;
  const details = [
    produkt.zustand && ["Condition", ({ sehr_gut: "Excellent", gut: "Good", akzeptabel: "Fair", restauriert: "Restored" } as Record<string, string>)[produkt.zustand] ?? produkt.zustand],
    produkt.material && ["Material", produkt.material],
    produkt.abmessungen?.breite && ["Width", `${produkt.abmessungen.breite} cm`],
    produkt.abmessungen?.hoehe && ["Height", `${produkt.abmessungen.hoehe} cm`],
    produkt.abmessungen?.tiefe && ["Depth", `${produkt.abmessungen.tiefe} cm`],
  ].filter((x): x is string[] => Array.isArray(x));
  const hatStory = (produkt.inhalt_blocks?.length ?? 0) > 0;

  // „Похожее" — gleiche Kategorie, ähnlicher Preis. Bestand maskiert (Schaufenster).
  const aehnliche = maskBestandListe(
    await aehnlicheProdukte(produkt.id, produkt.kategorie_id ?? null, produkt.preis, 4).catch(() => []),
    kaufenAktiv,
  );

  return (
    <TelegramAuthGate optional browserHref={`/katalog/${encodeURIComponent(produkt.slug)}`} browserLabel="View piece on website">
      <ProductTheme>

        <header className="tg-product-header">
          <p className="tg-product-header-brand">Galerie der Zeit<span>Collection</span></p>
          <nav className="tg-product-navigation" aria-label="Collection navigation">
            <Link href="/tg" className="tg-product-nav-back">
              <ArrowLeft size={18} aria-hidden="true" /> Catalog
            </Link>
            {nextProduct && (
              <Link href={`/tg/produkt/${encodeURIComponent(nextProduct.slug)}`} className="tg-product-nav-next" prefetch={false}>
                <span>Next Piece</span><ArrowRight size={18} aria-hidden="true" />
              </Link>
            )}
          </nav>
        </header>

        <ImageGallery key={produkt.id} bilder={galerie} produktName={name} compact />

        {/* Info */}
        <div className="p-4">
          {produkt.kategorie_name && (
            <p
              className="text-[10px] uppercase font-medium mb-2"
              style={{
                letterSpacing: "0.28em",
                color:         "var(--tg-theme-link-color, var(--color-coral))",
              }}
            >
              {produkt.kategorie_name}
            </p>
          )}
          <div className="flex items-start gap-3">
            <h1
              className="flex-1 min-w-0"
              style={{
                fontFamily: "var(--font-sans)",
                fontWeight: 600,
                fontSize:   24,
                lineHeight: 1.1,
                color:      "var(--tg-theme-text-color, var(--color-ink))",
              }}
            >
              {name}
            </h1>
            {/* Heart-Toggle inline neben dem Titel */}
            <HeartToggle produktId={produkt.id} size={20} />
          </div>
          {/* Preis — bei verkauften Stücken komplett ausgeblendet */}
          <div className="flex items-baseline gap-3 mt-3">
            {produkt.verkauft ? (
              <p className="text-lg font-semibold uppercase" style={{ letterSpacing: "0.14em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
                Sold
              </p>
            ) : (
              <>
                <p style={{
                  fontFamily: "var(--font-sans)",
                  fontWeight: 700,
                  fontSize:   26,
                  lineHeight: 1,
                  color:      "var(--tg-theme-text-color, var(--color-ink))",
                }}>
                  {inquiryOnly ? "Price on request" : formatPreis(produkt.preis, waehrung, true)}
                </p>
                {produkt.originalpreis && !inquiryOnly && (
                  <p className="text-sm line-through"
                    style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
                    {formatPreis(produkt.originalpreis, waehrung, true)}
                  </p>
                )}
              </>
            )}
          </div>

          {produkt.era && (
            <p
              className="mt-1.5 text-sm"
              style={{
                fontFamily: "var(--font-italic)",
                fontStyle:  "italic",
                color:      "var(--tg-theme-hint-color, var(--color-ink-soft))",
              }}
            >
              {produkt.era}
            </p>
          )}

          {/* Reserviert-Badge (binär, beide Modi) */}
          {reserviert && (
            <p
              className="mt-3 inline-flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase font-medium"
              style={{
                letterSpacing: "0.22em",
                background:    "rgba(232,112,58,0.10)",
                color:         "var(--tg-theme-link-color, #A53E26)",
                border:        "1px solid rgba(232,112,58,0.40)",
              }}
            >
              ⏳ Reserved
            </p>
          )}

          {/* Schaufenster-Modus: nur binäre Verfügbarkeit, KEINE Stückzahl.
              Bei Reservierung übernimmt das Reserviert-Badge oben. */}
          {!kaufenAktiv && !reserviert && (
            <p
              className="mt-3 inline-flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase font-medium"
              style={{
                letterSpacing: "0.22em",
                background:    produkt.verkauft || produkt.lagerbestand <= 0 ? "rgba(120,120,120,0.12)" : "rgba(127,140,90,0.12)",
                color:         produkt.verkauft || produkt.lagerbestand <= 0 ? "var(--color-ink-mute)" : "var(--tg-product-available)",
                border:        `1px solid ${produkt.verkauft || produkt.lagerbestand <= 0 ? "rgba(120,120,120,0.30)" : "rgba(127,140,90,0.40)"}`,
              }}
            >
              {produkt.verkauft ? "Sold" : produkt.lagerbestand > 0 ? "✓ Available" : "Out of stock"}
            </p>
          )}
        <ProductMiniClient key={produkt.id}
          produktId={produkt.id}
          slug={produkt.slug}
          name={name}
          bildUrl={produkt.hauptbild_url ?? produkt.bilder?.[0]?.url ?? null}
          preisCents={inquiryOnly || produkt.verkauft ? 0 : Math.round(produkt.preis * 100)}
          /* Schaufenster: exakten Bestand NICHT in den Client-Payload geben. */
          lagerbestand={kaufenAktiv ? produkt.lagerbestand : (produkt.lagerbestand > 0 ? 1 : 0)}
          verkauft={produkt.verkauft}
          reserviert={reserviert}
          waehrung={(produkt.waehrung as "KZT"|"EUR"|"USD"|"RUB") ?? "USD"}
          kaufenAktiv={kaufenAktiv}
          anfrageOnly={inquiryOnly}
          variants={inquiryOnly || produkt.verkauft ? [] : (produkt.variants ?? []).map(v => kaufenAktiv ? v : { ...v, inventory_quantity: v.inventory_quantity > 0 ? 1 : 0 })}
        />
          {produkt.verkauft ? (
            <div className="mt-3 space-y-2">
              <Link
                href={inquiryHref}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-4 py-3 text-center text-sm font-semibold"
                style={{ background: "var(--color-coral)", color: "#171c19" }}
              >
                <MessageCircle size={16} />Find a similar piece
              </Link>
              <p className="text-xs leading-relaxed" style={{ color: "var(--tg-theme-hint-color, var(--color-ink-soft))" }}>
                This piece has been sold, but we can source a matching or similar vintage piece for you across Europe.
              </p>
            </div>
          ) : (
            <Link href={inquiryHref} className="mt-2 flex min-h-11 items-center justify-center gap-2 text-sm underline" style={{ color: "var(--tg-theme-link-color)" }}><MessageCircle size={16} />Inquire about this piece</Link>
          )}
          <ProductLocationNote location={produkt.versandstandort} available={!produkt.verkauft && !reserviert && produkt.lagerbestand > 0} telegram />
          <ProductDeliveryNote href={inquiryHref} telegram location={produkt.versandstandort} />
          {details.length > 0 && <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {details.map(([label, value]) => <div key={label} className="contents"><dt style={{ color: "var(--tg-theme-hint-color)" }}>{label}</dt><dd className="text-right break-words">{value}</dd></div>)}
          </dl>}
          {kurz && <p className="mt-4 text-sm leading-relaxed">{kurz}</p>}

          {/* Editorial-Story (block-basiert) — wie auf der Web-Detailseite */}
          {hatStory && (
            <div className="mt-6">
              <ProduktStory blocks={produkt.inhalt_blocks} locale={locale} />
            </div>
          )}

        </div>

        {/* ✦ Из Instagram — verknüpfte Posts (native Karten, kein embed.js) */}
        {igPosts.length > 0 && (
          <section className="px-4 pt-2 pb-4">
            <div className="flex items-center gap-1.5 mb-3">
              <InstagramIcon className="w-3.5 h-3.5" style={{ color: "var(--color-coral)" }} />
              <h2 className="text-[11px] uppercase font-medium"
                style={{ letterSpacing: "0.22em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
                From Instagram
              </h2>
            </div>
            <div className="flex flex-col gap-2">
              {igPosts.map(ig => {
                const TypIcon = ig.typ === "reel" ? Film : ig.typ === "tv" ? Tv : ImageIcon;
                const typLabel = ig.typ === "reel" ? "Reel" : ig.typ === "tv" ? "IGTV" : "Post";
                return (
                  <div key={ig.id} style={{
                    background: "var(--tg-theme-section-bg-color, #fff)",
                    border: "1px solid var(--color-line)", borderRadius: 6, overflow: "hidden",
                  }}>
                    <div className="flex items-center gap-3 p-3">
                      {/* IG gradient icon */}
                      <div className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full"
                        style={{ background: "linear-gradient(135deg,#f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)" }}>
                        <InstagramIcon className="w-4 h-4" style={{ color: "#fff" }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          {ig.kategorie_name && (
                            <span className="text-[9px] uppercase font-medium"
                              style={{ letterSpacing: "0.18em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
                              {ig.kategorie_name}
                            </span>
                          )}
                          <span className="flex items-center gap-0.5 text-[9px]"
                            style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
                            <TypIcon className="w-2.5 h-2.5" />{typLabel}
                          </span>
                        </div>
                        <p className="text-sm truncate"
                          style={{ fontFamily: "var(--font-display)", color: "var(--tg-theme-text-color, var(--color-ink))" }}>
                          {ig.titel || ig.shortcode}
                        </p>
                      </div>
                    </div>
                    <a href={ig.permalink} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 py-2.5 text-[11px] uppercase font-medium"
                      style={{ borderTop: "1px solid var(--color-line)", letterSpacing: "0.18em",
                        color: "var(--color-coral)", touchAction: "manipulation" }}>
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Instagram
                    </a>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* „Похожее" — ähnliche Produkte (gleiche Kategorie, ähnlicher Preis) */}
        {aehnliche.length > 0 && (
          <section className="px-4 pt-2">
            <h2
              className="text-[11px] uppercase font-medium mb-3"
              style={{
                letterSpacing: "0.22em",
                color:         "var(--tg-theme-link-color, var(--color-coral))",
              }}
            >
              Similar Pieces
            </h2>
            <div
              className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {aehnliche.map(a => {
                const w = (a.waehrung as "KZT"|"EUR"|"USD"|"RUB"|undefined) ?? "USD";
                return (
                  <Link
                    key={a.id}
                    href={`/tg/produkt/${a.slug}`}
                    className="block shrink-0"
                    style={{ width: 132, touchAction: "manipulation" }}
                  >
                    <div
                      className="relative w-full overflow-hidden"
                      style={{ aspectRatio: "4/5", background: "var(--color-paper-warm)" }}
                    >
                      {a.hauptbild_url && (
                        <Image src={a.hauptbild_url} alt={a.name} fill sizes="132px" className="object-cover" />
                      )}
                      {(a.verkauft || a.reserviert) && (
                        <span
                          className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9px] uppercase font-medium"
                          style={{
                            letterSpacing: "0.14em",
                            background:    a.verkauft ? "rgba(15,20,48,0.82)" : "rgba(201,168,76,0.92)",
                            color:         a.verkauft ? "var(--color-gold, #C9A84C)" : "#1a1410",
                            backdropFilter:"blur(4px)",
                          }}
                        >
                          {a.verkauft ? "Sold" : "Reserved"}
                        </span>
                      )}
                    </div>
                    <h3
                      className="line-clamp-2 mt-1.5"
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize:   14,
                        lineHeight: 1.15,
                        color:      "var(--tg-theme-text-color, var(--color-ink))",
                      }}
                    >
                      {a.name}
                    </h3>
                    <p
                      className="mt-0.5"
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize:   13,
                        color:      "var(--tg-theme-text-color, var(--color-ink))",
                      }}
                    >
                      {formatPreis(a.preis, w)}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

      </ProductTheme>
    </TelegramAuthGate>
  );
}
