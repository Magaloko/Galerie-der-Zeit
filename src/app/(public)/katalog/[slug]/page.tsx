import { Suspense } from "react";
import { notFound } from "next/navigation";
import { oeffentlichesProduktBySlug, aehnlicheProdukte } from "@/lib/db/produkte-public";
import { attributeFuerKategorie } from "@/lib/db/kategorie-attribute";
import { kontaktKanaeleLaden, whatsappUrl, telegramUrl } from "@/lib/db/kontakt-kanaele";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { InstagramEmbeds } from "@/components/produkte/instagram-embeds";
import { RelatedProductsVintage } from "@/components/produkte/related-products-vintage";
import { ImageGallery } from "@/components/produkte/image-gallery";
import { ProduktDetailSidebar } from "@/components/produkte/produkt-detail-sidebar";
import { ProductSpecsPassport } from "@/components/produkte/product-specs-passport";
import { JsonLd } from "@/components/seo/json-ld";
import { productSchema, breadcrumbSchema } from "@/lib/seo/schemas";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { formatPreis } from "@/lib/utils/preis";
import { markdownToHtml } from "@/lib/utils/markdown";
import { i18nOr } from "@/lib/utils/i18n-text";
import type { Metadata } from "next";
import { productMetadata } from "@/lib/seo/product-metadata";
import { getDictionary, getLocale } from "@/i18n";
import { siteUrl } from "@/lib/site-url";
import { isFeatureEnabled } from "@/lib/db/feature-flags";
import { maskBestandListe } from "@/lib/utils/showcase-mask";
import { ProduktStory } from "@/components/produkte/produkt-story";
import { ProductStoryPassport } from "@/components/produkte/product-story-passport";
import { productInquiryMessage, telegramInquiryUrl, whatsappInquiryUrl } from "@/lib/contact/inquiry-links";
import { ProductOrderActions } from "@/components/produkte/product-order-actions";
import { MobileProductContact } from "@/components/produkte/mobile-product-contact";
import { ProductViewTracker } from "@/components/produkte/product-view-tracker";
import heroStyles from "@/components/produkte/product-hero-vintage.module.css";

interface Props { params: Promise<{ slug: string }> }

function videoEmbedSrc(url: string): { type: "iframe" | "video"; src: string } | null {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (yt) return { type: "iframe", src: `https://www.youtube.com/embed/${yt[1]}` };
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return { type: "iframe", src: `https://player.vimeo.com/video/${vm[1]}` };
  if (/\.(mp4|webm|mov)(?:\?.*)?$/i.test(url)) return { type: "video", src: url };
  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [p, locale] = await Promise.all([
    oeffentlichesProduktBySlug(slug),
    getLocale(),
  ]);
  if (!p) return { title: "Piece Not Found" };
  const lokalName = i18nOr(p.name_i18n, locale, p.name);
  const lokalKurz = i18nOr(p.kurzbeschreibung_i18n, locale, p.kurzbeschreibung);
  return productMetadata({ slug, name: lokalName, title: p.seo_titel,
    description: p.seo_beschreibung || lokalKurz,
    image: p.hauptbild_url || p.bilder?.[0]?.url,
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * Produkt-Detail-Page v2 — Welle 2+3
 *
 * Layout (Reference-inspired):
 *  1. Breadcrumb-Bar (top, bone bg)
 *  2. Title CENTERED above gallery (uppercase eyebrow → display title)
 *  3. Full-width Image-Gallery (side-by-side slider mit Lightbox)
 *  4. Mobile-only: kompakter CTA-Strip nach Gallery
 *  5. 2-Spalten:
 *     - Left (2/3): ExpandableSections (Описание, Характеристики,
 *       Состояние mit ConditionMeter, Происхождение, Tags)
 *     - Right (1/3): Sticky ProduktDetailSidebar
 *  6. Story-Band (full-width, bone — wie vorher)
 *  7. Video — wie vorher
 *  8. Dateien & Zertifikate — wie vorher
 *  9. Instagram-Embeds — wie vorher
 * 10. Related Products — wie vorher
 * ────────────────────────────────────────────────────────────────────────── */
export default async function ProduktDetailPage({ params }: Props) {
  const { slug } = await params;
  const [produkt, { t }, kontakt, settings, kaufenAktiv] = await Promise.all([
    oeffentlichesProduktBySlug(slug),
    getDictionary(),
    kontaktKanaeleLaden().catch(() => null),
    systemEinstellungenLaden().catch(() => null),
    isFeatureEnabled("kaufen_aktiv").catch(() => true),
  ]);
  if (!produkt) notFound();

  const locale = await getLocale();
  const name   = i18nOr(produkt.name_i18n,             locale, produkt.name);
  const kurz   = i18nOr(produkt.kurzbeschreibung_i18n, locale, produkt.kurzbeschreibung);
  const lang   = i18nOr(produkt.beschreibung_i18n,     locale, produkt.beschreibung);
  const hatStory = (produkt.inhalt_blocks?.length ?? 0) > 0;

  const instagramUrls = produkt.instagram_urls ?? [];
  const galerie = produkt.bilder ?? [];

  // Legacy hauptbild_url + rueckbild_url als virtuelle Bilder einfügen
  const extraBilder: typeof galerie = [];
  if (produkt.hauptbild_url) {
    extraBilder.push({
      id: "haupt", produkt_id: produkt.id, url: produkt.hauptbild_url,
      url_thumb: null, url_medium: null, url_large: null, format: null,
      alt_text: name, sortierung: -2, ist_hauptbild: true,
      breite: null, hoehe: null, dateigroesse: null, erstellt_am: produkt.erstellt_am,
    });
  }
  if (produkt.rueckbild_url) {
    extraBilder.push({
      id: "rueck", produkt_id: produkt.id, url: produkt.rueckbild_url,
      url_thumb: null, url_medium: null, url_large: null, format: null,
      alt_text: `${name} — reverse view`, sortierung: -1, ist_hauptbild: false,
      breite: null, hoehe: null, dateigroesse: null, erstellt_am: produkt.erstellt_am,
    });
  }
  const bilder = [
    ...extraBilder,
    ...galerie.filter(b => b.url !== produkt.hauptbild_url && b.url !== produkt.rueckbild_url),
  ];

  const waehrung = (produkt.waehrung as "KZT" | "EUR" | "USD" | "RUB" | undefined) ?? "USD";

  // ── Kontakt-URLs vorbereiten (für Sidebar + Mobile-Strip) ─────────────
  const productUrl    = siteUrl(`/katalog/${produkt.slug}`);
  const waBaseUrl     = kontakt ? whatsappUrl(kontakt.whatsapp_nummer) : null;
  const tgProfileUrl  = kontakt ? telegramUrl(kontakt.telegram_channel) : null;
  const inquiryText   = productInquiryMessage({
    name,
    price: produkt.preis,
    currency: waehrung,
    url: productUrl,
  });
  const waUrl         = whatsappInquiryUrl(waBaseUrl, inquiryText);
  const tgUrl         = tgProfileUrl ?? telegramInquiryUrl(productUrl, inquiryText);
  const igUrl         = kontakt?.instagram_handle
    ? `https://instagram.com/${kontakt.instagram_handle.replace(/^@/, "")}`
    : null;

  // ── JSON-LD ───────────────────────────────────────────────────────────
  const allImages = bilder.map(b => b.url).filter(Boolean);
  const productJsonLd = productSchema({
    id:          produkt.id,
    slug:        produkt.slug,
    name:        name,
    description: kurz ?? undefined,
    images:      allImages,
    price:       produkt.verkauft ? null : produkt.preis,
    currency:    waehrung,
    inStock:     produkt.lagerbestand > 0 && !produkt.verkauft,
    condition:   "used",
    sku:         String(produkt.id),
    category:    produkt.kategorie_name ?? undefined,
  });
  const breadcrumbJsonLd = breadcrumbSchema([
    { name: "Home", url: "/" },
    { name: t.nav.katalog, url: "/katalog" },
    ...(produkt.kategorie_name && produkt.kategorie_slug
      ? [{ name: produkt.kategorie_name, url: `/kategorien/${produkt.kategorie_slug}` }]
      : []),
    { name, url: `/katalog/${produkt.slug}` },
  ]);

  // ── Kategorie-spezifische Attribute (meta.attribute, Phase 1b) ────────
  // Definitionen der Kategorie (inkl. Eltern) auflösen → Werte aus meta lesen
  // und in lesbare Spec-Zeilen formatieren (Label, Einheit, Options-Labels).
  const metaAttr =
    produkt.meta && typeof produkt.meta === "object" && !Array.isArray(produkt.meta)
      ? ((produkt.meta as Record<string, unknown>).attribute as Record<string, unknown> | undefined)
      : undefined;
  const attrDefs = produkt.kategorie_id
    ? await attributeFuerKategorie(produkt.kategorie_id).catch(() => [])
    : [];
  const attrSpecs = attrDefs
    .map(def => {
      const raw = metaAttr?.[def.attribut_key];
      if (raw === undefined || raw === null) return null;
      let value: string;
      if (def.typ === "boolean") {
        value = raw ? "Yes" : "No";
      } else if (def.typ === "select") {
        value = def.optionen?.find(o => o.value === raw)?.label ?? String(raw);
      } else if (def.typ === "multiselect") {
        if (!Array.isArray(raw) || raw.length === 0) return null;
        value = raw.map(v => def.optionen?.find(o => o.value === v)?.label ?? String(v)).join(", ");
      } else {
        const s = String(raw).trim();
        if (!s) return null;
        value = def.einheit ? `${s} ${def.einheit}` : s;
      }
      return { label: def.label, value };
    })
    .filter((x): x is { label: string; value: string } => Boolean(x));

  // ── Spec-Items für Характеристики-Section ─────────────────────────────
  const specs = [
    produkt.kategorie_name && { label: "Category",   value: produkt.kategorie_name },
    produkt.era            && { label: "Era",        value: produkt.era },
    produkt.herkunft       && { label: "Origin",     value: produkt.herkunft },
    produkt.material       && { label: "Material",   value: produkt.material },
    ...attrSpecs,
    produkt.abmessungen?.breite  && { label: "Width",  value: `${produkt.abmessungen.breite} cm` },
    produkt.abmessungen?.hoehe   && { label: "Height", value: `${produkt.abmessungen.hoehe} cm` },
    produkt.abmessungen?.tiefe   && { label: "Depth",  value: `${produkt.abmessungen.tiefe} cm` },
    produkt.abmessungen?.gewicht && { label: "Weight", value: `${produkt.abmessungen.gewicht} kg` },
    produkt.artikel_code   && { label: "SKU",        value: produkt.artikel_code },
  ].filter((x): x is { label: string; value: string } => Boolean(x));

  return (
    <div style={{ background: "var(--color-paper)", color: "var(--color-ink)" }}>
      <ProductViewTracker productId={produkt.id} />
      <JsonLd id="product" data={[productJsonLd, breadcrumbJsonLd]} />

      {/* ── Vintage Product Hero: Back Link + Editorial Title + Ornate Gallery + Antique Purchase Card ── */}
      {(() => {
        const displayTitle = name.trim() ? name.trim().charAt(0).toUpperCase() + name.trim().slice(1) : name;
        const backHref = produkt.kategorie_slug ? `/kategorien/${produkt.kategorie_slug}` : "/katalog";
        const backLabel = produkt.kategorie_name || t.nav.katalog;
        const originTag =
          produkt.versandstandort === "austria"
            ? "Vienna"
            : produkt.versandstandort === "almaty"
              ? "In Stock"
              : null;
        const eyebrowText = [produkt.kategorie_name, originTag].filter(Boolean).join(" • ");
        const originPillText =
          produkt.versandstandort === "austria"
            ? "Vienna • Worldwide Shipping"
            : produkt.versandstandort === "almaty"
              ? "In Stock • Ready to Ship"
              : "Worldwide Shipping";
        const isReserved = Boolean(produkt.reserviert_bis && new Date(produkt.reserviert_bis) > new Date());
        const cornerSvg = (cls: string) => (
          <svg className={`${heroStyles.galleryCorner} ${cls}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="#9E8350" strokeWidth="1.3" />
            <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="#B69B66" strokeWidth="0.9" />
            <path d="M6 14C9 14 11 11 11 8C11 11 14 11 14 6" stroke="#9E8350" strokeWidth="1" />
            <circle cx="9.5" cy="9.5" r="1.5" fill="#9E8350" />
          </svg>
        );

        return (
          <section className={heroStyles.hero}>
            <div className={heroStyles.container}>
              <nav className={heroStyles.backNav} aria-label="Navigation">
                <Link href={backHref} className={heroStyles.backLink}>
                  <ChevronLeft className="w-4 h-4" />
                  <span>{backLabel}</span>
                </Link>
                <p className={heroStyles.lotCode}>
                  Lot {produkt.artikel_code || String(produkt.id).slice(0, 8).toUpperCase()}
                </p>
              </nav>

              <header className={heroStyles.header}>
                {eyebrowText && (
                  <div className={heroStyles.eyebrow}>
                    <span className={heroStyles.diamond} aria-hidden="true" />
                    <span>{eyebrowText}</span>
                    <span className={heroStyles.diamond} aria-hidden="true" />
                  </div>
                )}
                <h1 className={heroStyles.title}>{displayTitle}</h1>
                {produkt.era && <p className={heroStyles.era}>{produkt.era}</p>}
              </header>

              <div className={heroStyles.galleryWrapper}>
                <div className={heroStyles.galleryFrame}>
                  <div className={heroStyles.galleryInner}>
                    {cornerSvg(heroStyles.galleryCornerTopLeft)}
                    {cornerSvg(heroStyles.galleryCornerTopRight)}
                    {cornerSvg(heroStyles.galleryCornerBottomLeft)}
                    {cornerSvg(heroStyles.galleryCornerBottomRight)}
                    <div className={heroStyles.galleryViewport}>
                      <ImageGallery key={produkt.id} bilder={bilder} produktName={displayTitle} vintage />
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Cohesive Antique Purchase Card */}
              <div className="lg:hidden">
                <section className={heroStyles.purchaseCard} aria-label="Order piece">
                  <div className={heroStyles.purchaseInner}>
                    {!produkt.verkauft && (
                      <div className={heroStyles.priceRow}>
                        <span className={heroStyles.priceValue}>
                          {produkt.b2c_mode === "teaser" ? "Price on request" : formatPreis(produkt.preis, waehrung)}
                        </span>
                        <span className={heroStyles.originPill}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                            <circle cx="12" cy="10" r="3" />
                          </svg>
                          <span>{originPillText}</span>
                        </span>
                      </div>
                    )}

                    <div className={heroStyles.antiqueOrderWrap}>
                      <ProductOrderActions
                        produkt={{
                          id: produkt.id,
                          slug: produkt.slug,
                          name: displayTitle,
                          preis: produkt.preis,
                          waehrung,
                          hauptbildUrl: produkt.hauptbild_url,
                          lagerbestand: kaufenAktiv ? produkt.lagerbestand : (produkt.lagerbestand > 0 ? 1 : 0),
                          verkauft: produkt.verkauft,
                          reserviert: isReserved,
                          b2c_mode: produkt.b2c_mode,
                          variants: produkt.variants ?? [],
                        }}
                        kaufenAktiv={kaufenAktiv}
                      />
                    </div>

                    {!produkt.verkauft && (
                      <MobileProductContact
                        produktId={produkt.id}
                        slug={produkt.slug}
                        name={displayTitle}
                        preis={produkt.preis}
                        waehrung={waehrung}
                        whatsappUrl={waUrl}
                        telegramUrl={tgUrl}
                        variant="vintage"
                      />
                    )}
                  </div>
                </section>

                {/* Antique Gallery Trust & Guarantees Card */}
                <div className={heroStyles.trustCard}>
                  <div className={heroStyles.trustItem}>
                    <svg className={heroStyles.trustIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <div>
                      <h3>Authenticity & Personal Curation</h3>
                      <p>Every piece is hand-selected in Europe with careful inspection of hallmarks and condition.</p>
                    </div>
                  </div>
                  <div className={heroStyles.trustItem}>
                    <svg className={heroStyles.trustIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                      <line x1="12" y1="22.08" x2="12" y2="12" />
                    </svg>
                    <div>
                      <h3>Careful Multi-Layer Packaging</h3>
                      <p>We securely pack delicate porcelain, glass, jewelry, and antiques for safe international transit.</p>
                    </div>
                  </div>
                  <div className={heroStyles.trustItem}>
                    <svg className={heroStyles.trustIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <div>
                      <h3>Photos & Video on Request</h3>
                      <p>We will send additional close-ups, hallmark details, and a short video before you order.</p>
                    </div>
                  </div>
                  <Link href="/dostavka" className={heroStyles.deliveryLink}>
                    Shipping & Returns →
                  </Link>
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* ── Story-Band — Антикварный паспорт лота (сразу после карточки покупки) ── */}
      {(hatStory || lang || kurz) && (() => {
        const zustandMap: Record<string, string> = {
          neu: "Mint / unworn",
          sehr_gut: "Excellent vintage",
          gut: "Good vintage",
          gebraucht: "Vintage with patina",
        };
        const deliveryLabel =
          produkt.versandstandort === "austria"
            ? "Ships from Vienna"
            : produkt.versandstandort === "almaty"
              ? "In Stock · Ready to Ship"
              : "Worldwide Shipping";
        const originLabel =
          produkt.herkunft?.trim() ||
          (produkt.versandstandort === "austria" ? "Austria" : produkt.versandstandort === "almaty" ? "Europe" : null);
        const conditionLabel =
          (produkt.zustand && zustandMap[produkt.zustand]) ||
          produkt.zustand ||
          "Excellent vintage";
        const passportSpecs = [
          originLabel && { label: "Origin", value: originLabel },
          { label: "Shipping", value: deliveryLabel },
          produkt.material?.trim() && { label: "Material", value: produkt.material.trim() },
          { label: "Condition", value: conditionLabel },
        ].filter((x): x is { label: string; value: string } => Boolean(x));

        const passportCtaLabel = produkt.verkauft ? "Find a Similar Piece" : "Reserve This Piece";
        const passportCtaHref = produkt.verkauft
          ? `/kontakt?produkt=${encodeURIComponent(produkt.slug)}&intent=find_similar`
          : (waUrl ?? `/kontakt?produkt=${encodeURIComponent(produkt.slug)}`);
        const descriptionMarkdown = lang || kurz || "";

        return (
          <ProductStoryPassport
            title={name}
            descriptionHtml={hatStory ? null : markdownToHtml(descriptionMarkdown)}
            storyContent={hatStory ? <ProduktStory blocks={produkt.inhalt_blocks} locale={locale} /> : undefined}
            specs={passportSpecs}
            ctaLabel={passportCtaLabel}
            ctaHref={passportCtaHref}
            ctaExternal={!produkt.verkauft && Boolean(waUrl)}
          />
        );
      })()}

      {/* ── 2-Col: Паспорт изделия (Характеристики + Состояние + Теги) + Desktop Sticky-Sidebar ── */}
      <section style={{ background: "#F7F3EB" }}>
        <div className="max-w-[1440px] mx-auto lg:px-14 lg:py-8 grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">

          {/* ── LEFT: Паспорт изделия ───────────────────────────────── */}
          <div className="lg:col-span-2">
            <ProductSpecsPassport
              specs={specs}
              zustand={produkt.zustand}
              tags={produkt.tags}
            />
          </div>

          {/* ── RIGHT: Sticky Sidebar (Desktop) ─────────────────────── */}
          <div className="hidden lg:block lg:col-span-1">
            <ProduktDetailSidebar
              produkt={{
                id:            produkt.id,
                slug:          produkt.slug,
                name,
                preis:         produkt.preis,
                originalpreis: produkt.originalpreis,
                waehrung,
                verkauft:      produkt.verkauft,
                reserviert:    !!produkt.reserviert_bis && new Date(produkt.reserviert_bis) > new Date() && !produkt.verkauft,
                /* Schaufenster: exakten Bestand nicht in den Client-Payload geben. */
                lagerbestand:  kaufenAktiv ? produkt.lagerbestand : (produkt.lagerbestand > 0 ? 1 : 0),
                hauptbildUrl:  bilder[0]?.url ?? null,
                b2c_mode:      produkt.b2c_mode,
                versandstandort: produkt.versandstandort,
                variants:      produkt.variants ?? [],
              }}
              kontakt={{
                whatsappUrl:  waUrl,
                telegramUrl:  tgUrl,
                telegramProfileUrl: tgProfileUrl,
                instagramUrl: igUrl,
                email:        null,
                telefon:      kontakt?.whatsapp_nummer ?? null,
              }}
              versandHinweis="Worldwide shipping from Vienna"
              kaufenAktiv={kaufenAktiv}
              kaspi={{
                aktiv: Boolean(settings?.payment_kaspi_enabled && settings?.payment_kaspi_trade_point_id.trim()),
                link:  null,  // Kaspi-Pay-Link wird im Checkout dynamisch erstellt
              }}
            />
          </div>
        </div>
      </section>

      {/* ── Video ──────────────────────────────────────────────── */}
      {produkt.video_url && (() => {
        const embed = videoEmbedSrc(produkt.video_url);
        if (!embed) return null;
        return (
          <section className="max-w-[1440px] mx-auto px-5 md:px-14 py-14 md:py-16">
            <p
              className="text-[11px] uppercase font-medium mb-4"
              style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
            >
              ◆ Video
            </p>
            <div
              className="relative w-full overflow-hidden"
              style={{ aspectRatio: "16 / 9", background: "var(--color-cobalt)" }}
            >
              {embed.type === "iframe" ? (
                <iframe
                  src={embed.src}
                  className="absolute inset-0 w-full h-full"
                  allow="accelerated-2d-canvas; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video src={embed.src} controls className="absolute inset-0 w-full h-full" />
              )}
            </div>
          </section>
        );
      })()}

      {/* ── Dateien & Zertifikate ──────────────────────────────── */}
      {((produkt.dateien?.length ?? 0) > 0 || (produkt.zertifikate?.length ?? 0) > 0) && (
        <section className="max-w-[1440px] mx-auto px-5 md:px-14 py-14 grid md:grid-cols-2 gap-10">
          {(produkt.dateien?.length ?? 0) > 0 && (
            <div>
              <p className="text-[11px] uppercase font-medium mb-4" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
                ◆ Documents
              </p>
              <div className="space-y-2">
                {produkt.dateien!.map(d => (
                  <a
                    key={d.id} href={d.url} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-4 py-3 hover:opacity-80 transition-opacity"
                    style={{ border: "1px solid var(--color-line)", background: "var(--color-bone)" }}
                  >
                    <span className="text-sm truncate" style={{ color: "var(--color-ink)" }}>📄 {d.name}</span>
                    {d.dateigroesse && (
                      <span className="text-xs flex-shrink-0" style={{ color: "var(--color-ink-mute)", fontFamily: "var(--font-mono)" }}>
                        {Math.round(d.dateigroesse / 1024)} KB
                      </span>
                    )}
                  </a>
                ))}
              </div>
            </div>
          )}
          {(produkt.zertifikate?.length ?? 0) > 0 && (
            <div>
              <p className="text-[11px] uppercase font-medium mb-4" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
                ◆ Certificates
              </p>
              <div className="space-y-2">
                {produkt.zertifikate!.map(z => (
                  <a
                    key={z.id} href={z.url} target="_blank" rel="noopener noreferrer"
                    className="block px-4 py-3 hover:opacity-80 transition-opacity"
                    style={{ border: "1px solid var(--color-coral)", background: "rgba(232,112,58,0.06)" }}
                  >
                    <p className="text-sm" style={{ color: "var(--color-ink)", fontFamily: "var(--font-display)", fontSize: 18 }}>{z.name}</p>
                    {(z.aussteller || z.datum) && (
                      <p className="text-xs mt-0.5" style={{ color: "var(--color-ink-mute)" }}>
                        {[z.aussteller, z.datum].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Instagram-Embeds ───────────────────────────────────── */}
      {instagramUrls.length > 0 && (
        <section
          className="max-w-[1440px] mx-auto px-5 md:px-14 py-12 md:py-16 border-t"
          style={{ borderColor: "var(--color-line)" }}
        >
          <InstagramEmbeds urls={instagramUrls} />
        </section>
      )}

      {/* ── Related — gestreamt via Suspense, blockt den First Paint nicht
           (eigener DB-Roundtrip, liegt unter dem Fold). ───────────────── */}
      <Suspense fallback={null}>
        <AehnlicheProdukteSektion
          produktId={produkt.id}
          kategorieId={produkt.kategorie_id ?? null}
          preis={produkt.preis}
          kaufenAktiv={kaufenAktiv}
          titel={t.produkt.aehnlich}
        />
      </Suspense>

    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * AehnlicheProdukteSektion — „Похожие товары" als eigene async-Insel.
 * In <Suspense> gewrappt, damit ihr separater DB-Query den ersten Seiten-
 * Paint nicht blockiert (sequenzieller Roundtrip, unter dem Fold).
 * ────────────────────────────────────────────────────────────────────────── */
async function AehnlicheProdukteSektion({
  produktId, kategorieId, preis, kaufenAktiv, titel,
}: {
  produktId:   string;
  kategorieId: number | null;
  preis:       number;
  kaufenAktiv: boolean;
  titel:       string;
}) {
  const aehnliche = await aehnlicheProdukte(produktId, kategorieId, preis, 4).catch(() => []);
  if (aehnliche.length === 0) return null;
  return (
    <RelatedProductsVintage
      produkte={maskBestandListe(aehnliche, kaufenAktiv)}
      titel={titel}
    />
  );
}
