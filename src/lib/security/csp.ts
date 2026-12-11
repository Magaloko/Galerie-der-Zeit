/* ──────────────────────────────────────────────────────────────────────────
 * Content-Security-Policy — Nonce-basierte Strict-Policy.
 *
 * Wird ZUNÄCHST als `Content-Security-Policy-Report-Only` ausgespielt (proxy.ts):
 * loggt Verstöße an `/api/csp-report`, BRICHT NICHTS. Nach Beobachtung echten
 * Traffics (inkl. Telegram-Mini-App, Stripe-Checkout, Instagram/YouTube/Vimeo-
 * Embeds, QR-Codes, Sentry) wird in einem separaten Schritt auf das erzwingende
 * `Content-Security-Policy` umgeschaltet.
 *
 * Quellen-Whitelist bewusst eng (sonst ist die Report-Only-Beobachtung wertlos):
 *  - script-src: Nonce + 'strict-dynamic' → Next-Hydration nonced; davon geladene
 *    Dritt-Skripte (Stripe.js, Telegram-WebApp, Sentry, Instagram-Embed) erbt die
 *    Vertrauenskette. Host-Allowlists werden bei 'strict-dynamic' ignoriert.
 *  - style-src: 'unsafe-inline' bewusst — Inline-`style={{…}}` ist im Code allgegenwärtig
 *    (Style-Injection ist ein deutlich geringeres Risiko als Script-Injection).
 *  - img/connect/frame: explizite Hosts (Supabase, Unsplash, QR, Instagram-CDN,
 *    Sentry-Ingest, Stripe, YouTube, Vimeo, Telegram).
 * ────────────────────────────────────────────────────────────────────────── */

export const CSP_REPORT_PATH = "/api/csp-report";

/**
 * @param strictFrameAncestors  true → `frame-ancestors 'self'` (Operator-Flächen
 *   /admin + /app dürfen NIE in einem fremden Frame liegen, Clickjacking-Schutz).
 *   false (Default) → zusätzlich Telegram erlaubt (Mini-App /tg wird dort geframed).
 */
export function buildCsp(nonce: string, opts?: { strictFrameAncestors?: boolean; localPreview?: boolean }): string {
  if (opts?.localPreview && process.env.NODE_ENV === "development") {
    return [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`,
      `script-src-elem 'self' 'nonce-${nonce}' 'strict-dynamic'`,
      "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
      "font-src 'self' data:", "connect-src 'self' ws://localhost:3010 ws://127.0.0.1:3010",
      "frame-src 'self'", "media-src 'self' blob:", "worker-src 'self' blob:",
      "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
    ].join("; ");
  }
  const frameAncestors = opts?.strictFrameAncestors
    ? `frame-ancestors 'self'`
    : `frame-ancestors 'self' https://*.telegram.org https://web.telegram.org`;
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    // Fallback für Browser ohne 'strict-dynamic'-Support (wird bei Support ignoriert):
    `script-src-elem 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://api.qrserver.com https://*.cdninstagram.com https://*.fbcdn.net https://www.googletagmanager.com https://*.google-analytics.com`,
    `font-src 'self' data:`,
    `connect-src 'self' https://*.supabase.co https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.de.sentry.io https://www.googletagmanager.com https://*.google-analytics.com https://analytics.google.com`,
    `frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.instagram.com https://js.stripe.com https://checkout.stripe.com https://*.telegram.org`,
    `media-src 'self' https: blob:`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    frameAncestors,
    `report-uri ${CSP_REPORT_PATH}`,
  ].join("; ");
}
