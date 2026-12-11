import { siteUrl } from "@/lib/site-url";

/* ──────────────────────────────────────────────────────────────────────────
 * JSON-LD Schema Generators
 *
 * Erzeugt schema.org-konforme JSON-LD-Objekte (kein <script>-Tag — der wird
 * von der <JsonLd>-Komponente um das Objekt gewrapped, damit Next.js mit
 * dangerouslySetInnerHTML keine Hydration-Warnungen wirft).
 *
 * Quellen-of-Truth:
 *  - https://schema.org/Store, /Product, /Offer, /BreadcrumbList
 *  - Google Merchant Center Product-Spezifikation (für Shopping-Eligibility)
 * ────────────────────────────────────────────────────────────────────────── */

type Currency = "KZT" | "EUR" | "USD" | "RUB";

export function getSiteUrl(): string {
  return siteUrl();
}

/** Organization / Store — Layout-Level. */
export function storeSchema(opts: {
  address?:  { street?: string; postalCode?: string; locality?: string; country?: string };
  email?:    string;
  telephone?: string;
  sameAs?:    string[];
}) {
  const url = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type":    "OnlineStore",
    "@id":      `${url}/#store`,
    name:        "Galerie der Zeit",
    url,
    logo:        `${url}/images/galerie-logo.png`,
    image:       `${url}/opengraph-image`,
    description: "Online gallery of curated European vintage jewelry, watches, silverware, and antiques shipped worldwide from Vienna.",
    areaServed: "Worldwide",
    ...(opts.email && { email: opts.email }),
    ...(opts.telephone && { telephone: opts.telephone }),
    ...(opts.sameAs && opts.sameAs.length > 0 && { sameAs: opts.sameAs }),
  };
}

/** Product — pro Produkt-Detail-Seite.
 *
 * Hinweis: PostgreSQL `numeric` kommt via node-pg als JavaScript-String —
 * obwohl der TS-Type oft `number` sagt. `toNum` deckt beide Fälle ab.
 */
export function productSchema(opts: {
  id:          number | string;
  slug:        string;
  name:        string;
  description?: string;
  images:      string[];
  price?:      number | string | null;
  currency:    Currency;
  inStock:     boolean;
  condition?:  "new" | "used" | "refurbished";
  brand?:      string;
  sku?:        string;
  category?:   string;
}) {
  const url = getSiteUrl();
  const productUrl = `${url}/katalog/${opts.slug}`;
  const conditionMap = {
    new:         "https://schema.org/NewCondition",
    used:        "https://schema.org/UsedCondition",
    refurbished: "https://schema.org/RefurbishedCondition",
  } as const;
  const absImages = opts.images
    .filter(Boolean)
    .map(img => img.startsWith("http") ? img : `${url}${img.startsWith("/") ? "" : "/"}${img}`);

  const priceNum = opts.price == null ? NaN : typeof opts.price === "string" ? parseFloat(opts.price) : opts.price;
  const hasPrice = Number.isFinite(priceNum);
  const priceFormatted = hasPrice ? priceNum.toFixed(2) : undefined;

  return {
    "@context":   "https://schema.org",
    "@type":      "Product",
    "@id":        `${productUrl}#product`,
    name:          opts.name,
    ...(opts.description && { description: opts.description }),
    ...(absImages.length > 0 && { image: absImages }),
    sku:           opts.sku ?? String(opts.id),
    ...(opts.category && { category: opts.category }),
    ...(opts.brand?.trim() && { brand: { "@type": "Brand", name: opts.brand.trim() } }),
    offers: {
      "@type":         "Offer",
      url:             productUrl,
      ...(hasPrice ? { priceCurrency: opts.currency, price: priceFormatted } : {}),
      availability:    opts.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition:   conditionMap[opts.condition ?? "used"],
      seller: { "@type": "Organization", name: "Galerie der Zeit" },
    },
  };
}

/** BreadcrumbList — Katalog / Produkt-Detail / Kategorie-Listen. */
export function breadcrumbSchema(items: { name: string; url: string }[]) {
  const base = getSiteUrl();
  return {
    "@context":       "https://schema.org",
    "@type":          "BreadcrumbList",
    itemListElement:  items.map((it, i) => ({
      "@type":   "ListItem",
      position:  i + 1,
      name:      it.name,
      item:      it.url.startsWith("http") ? it.url : `${base}${it.url}`,
    })),
  };
}

/** WebSite + SearchAction — ermöglicht Google Sitelinks-Suchfeld. */
export function websiteSchema() {
  const url = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type":    "WebSite",
    "@id":      `${url}/#website`,
    url,
    name:        "Galerie der Zeit",
    inLanguage:  ["ru-KZ"],
    potentialAction: {
      "@type":       "SearchAction",
      target: {
        "@type":      "EntryPoint",
        urlTemplate:  `${url}/katalog?suche={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}
