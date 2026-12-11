import { auth } from "@/lib/auth/config";
import { NextResponse, type NextRequest } from "next/server";
import type { Session } from "next-auth";
import { isValidReferralCode } from "@/lib/affiliate/referral-code";
import { buildCsp } from "@/lib/security/csp";
import crypto from "crypto";

type NextAuthRequest = NextRequest & { auth?: Session | null };

// ---------------------------------------------------------------------------
// In-Memory Rate-Limiter (Login / Payment). Single-Instance OK; für Multi-
// Instance später gegen Redis ersetzen.
// ---------------------------------------------------------------------------
interface Bucket {
  count: number;
  resetAt: number;
}
const buckets = new Map<string, Bucket>();

function rateLimitKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const ip = forwarded ? forwarded.split(",")[0].trim() : (realIp ?? "unknown");
  return `${ip}|${req.nextUrl.pathname}`;
}

function isRateLimited(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (now > bucket.resetAt) buckets.delete(key);
  }
}, 5 * 60 * 1000);

function tooManyRequests(req: NextRequest, message: string): NextResponse {
  return new NextResponse(
    JSON.stringify({ error: message }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": "60",
      },
    }
  );
}

const APP_MODULES = new Set([
  "affiliates", "assistent", "auszahlungen", "b2b", "bestellungen", "brands", "commerce",
  "coupons", "crm", "einstellungen", "heros", "journal", "kategorien",
  "kontakt", "kunden", "landing", "leads", "loyalty", "newsletter",
  "preisanalyse", "produkte", "provisionen", "rechnungen", "statistiken",
]);

function isMobilePhoneRequest(req: NextRequest): boolean {
  if (req.headers.get("sec-ch-ua-mobile") === "?1") return true;
  const ua = req.headers.get("user-agent") ?? "";
  return /Android.*Mobile|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

// ---------------------------------------------------------------------------
// Auth-Proxy + Affiliate-Tracking + Security-Layer
// ---------------------------------------------------------------------------
export default auth((req: NextAuthRequest) => {
  const { pathname, searchParams } = req.nextUrl;
  const isLoggedIn   = !!req.auth;
  const role         = req.auth?.user?.role;

  // ── Telegram Mini App Guard auf /api/auth/callback/telegram ────────────
  // Falls die BotFather Main-App-URL versehentlich auf den OIDC-Callback
  // zeigt, landen Mini-App-Starts (`?tgWebAppStartParam=...` oder ohne
  // OAuth-`code`/`error`) hier statt auf `/tg`. Echte OIDC-Callbacks tragen
  // immer `code` oder `error` und laufen unverändert zu NextAuth durch.
  if (
    pathname === "/api/auth/callback/telegram" &&
    req.method === "GET" &&
    !searchParams.has("code") &&
    !searchParams.has("error")
  ) {
    const target = new URL("/tg" + req.nextUrl.search, req.nextUrl);
    return NextResponse.redirect(target, 307);
  }

  // ── Rate-Limiting: Auth-Endpunkte ─────────────────────────────────────
  // GET/HEAD der Login-Seite dürfen beliebig oft geladen werden: Browser und
  // Telegram-WebViews rufen Dokument/RSC mehrfach ab, ohne dass dabei ein
  // Anmeldeversuch stattfindet. POST und die Auth-Endpunkte weiter drosseln.
  const isLoginAttempt = ["/login", "/kunde/anmelden", "/affiliate/anmelden"].includes(pathname)
    && req.method === "POST";
  if (isLoginAttempt || (pathname.startsWith("/api/auth") && req.method === "POST")) {
    if (isRateLimited(rateLimitKey(req), 10, 60)) {
      return tooManyRequests(req, "Слишком много попыток. Попробуйте позже.");
    }
  }

  // ── Rate-Limiting: Zahlungs-Endpunkte ──────────────────────────────────
  if (pathname.startsWith("/api/checkout") || pathname.startsWith("/api/payment")) {
    if (isRateLimited(rateLimitKey(req), 30, 60)) {
      return tooManyRequests(req, "Слишком много запросов. Попробуйте позже.");
    }
  }

  // ─── ?ref=CODE auf öffentlichen Seiten → Cookie setzen ───────────────────
  //   (Tieferer DB-Lookup + Klick-Log erfolgt nur bei /r/[code] Short-Links)
  //   DSGVO: nur setzen wenn Consent (vm_consent_aff=1)
  const refParam = searchParams.get("ref");
  if (refParam && isValidReferralCode(refParam)) {
    const codeUp     = refParam.toUpperCase();
    const consentOk  = req.cookies.get("vm_consent_aff")?.value === "1";
    const cleanUrl   = new URL(req.nextUrl);
    cleanUrl.searchParams.delete("ref");

    const response = NextResponse.redirect(cleanUrl);
    if (consentOk) {
      response.cookies.set("aff_ref", JSON.stringify({
        code:     codeUp,
        klick_id: null,
        set_at:   Date.now(),
      }), {
        httpOnly: true,
        sameSite: "lax",
        secure:   process.env.NODE_ENV === "production",
        path:     "/",
        maxAge:   30 * 24 * 60 * 60,
      });
    }
    // Wenn kein Consent: redirect ohne Cookie (User kann ihn später im Banner geben)
    return response;
  }

  // ─── Operator-Bereiche (/admin = klassisch PC, /app = mobile App-Shell) ──
  //   Beide nur für admin/superadmin. Telegram-Mini-App (/tg) eigene Logik.
  //   Geräte-Routing (GET/HEAD): Handy → automatisch /app, PC → automatisch /admin.
  if (pathname.startsWith("/admin") || pathname.startsWith("/app")) {
    if (!isLoggedIn) {
      const url = new URL("/login", req.nextUrl);
      url.searchParams.set("callbackUrl", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
    if (role !== "admin" && role !== "superadmin") {
      return NextResponse.redirect(new URL(role === "affiliate" ? "/affiliate" : "/kunde", req.nextUrl));
    }

    const isNavigationMethod = req.method === "GET" || req.method === "HEAD";
    if (isNavigationMethod) {
      const mobile = isMobilePhoneRequest(req);
      if (mobile && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
        const rest = pathname.slice("/admin".length);
        const firstSeg = rest.replace(/^\/+/, "").split("/")[0] ?? "";
        const targetPath = !firstSeg || APP_MODULES.has(firstSeg) ? `/app${rest}` : "/app";
        const target = new URL(targetPath + req.nextUrl.search, req.nextUrl);
        return NextResponse.redirect(target);
      }
      if (!mobile && (pathname === "/app" || pathname.startsWith("/app/"))) {
        const rest = pathname.slice("/app".length);
        const targetPath = !rest || rest === "/" || rest.startsWith("/menu") ? "/admin" : `/admin${rest}`;
        const target = new URL(targetPath + req.nextUrl.search, req.nextUrl);
        return NextResponse.redirect(target);
      }
    }
  }

  // ─── Affiliate-Bereich ───────────────────────────────────────────────────
  // Öffentliche Partnerprogramm-/Registrierungs-/AGB-Seiten wurden entfernt und
  // sollen sauber 404 liefern (nicht nach /affiliate/anmelden umleiten).
  if (
    pathname.startsWith("/affiliate") &&
    !pathname.startsWith("/affiliate/anmelden") &&
    !pathname.startsWith("/affiliate/registrieren") &&
    !pathname.startsWith("/affiliate/passwort-vergessen") &&
    !pathname.startsWith("/affiliate/programm") &&
    !pathname.startsWith("/affiliate/agb")
  ) {
    if (!isLoggedIn) {
      const url = new URL("/affiliate/anmelden", req.nextUrl);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
    if (role !== "affiliate") {
      return NextResponse.redirect(new URL(role === "admin" || role === "superadmin" ? "/admin" : "/kunde", req.nextUrl));
    }
  }

  // ─── Customer-Bereich ────────────────────────────────────────────────────
  if (
    pathname.startsWith("/kunde") &&
    !pathname.startsWith("/kunde/anmelden") &&
    !pathname.startsWith("/kunde/registrieren") &&
    !pathname.startsWith("/kunde/passwort-vergessen") &&
    !pathname.startsWith("/kunde/passwort-neu") &&
    pathname !== "/kunde/telegram-claim" &&
    !pathname.startsWith("/kunde/bestaetigt")
  ) {
    if (!isLoggedIn) {
      const url = new URL("/kunde/anmelden", req.nextUrl);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
    if (role !== "customer") {
      return NextResponse.redirect(new URL("/", req.nextUrl));
    }
  }

  // ─── Login-Seiten: eingeloggte umleiten ──────────────────────────────────
  //   Admin/Superadmin landen in ihrer bevorzugten Operator-View
  //   (Cookie gdt_admin_view, Default = "app"). Telegram bleibt davon
  //   unberührt — /tg hat eigenen Auth-Flow.
  if (pathname === "/login" && isLoggedIn) {
    const mobile = isMobilePhoneRequest(req);
    const ziel = role === "affiliate" ? "/affiliate"
               : role === "customer"  ? "/kunde"
               : mobile ? "/app" : "/admin";
    return NextResponse.redirect(new URL(ziel, req.nextUrl));
  }
  if (pathname === "/affiliate/anmelden" && isLoggedIn && role === "affiliate") {
    return NextResponse.redirect(new URL("/affiliate", req.nextUrl));
  }
  if (pathname === "/kunde/anmelden" && isLoggedIn && role === "customer") {
    return NextResponse.redirect(new URL("/kunde", req.nextUrl));
  }

  // x-pathname-Header durchreichen, damit Server-Components/Actions die aktuelle
  // Route kennen (für getModuleBase() → /app vs /admin). Header wird am Request
  // gesetzt, nicht an der Response — so liest ihn das Server-Rendering.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);

  // ─── CSP (ENFORCED) mit Per-Request-Nonce ───────────────────────────────
  //   Nur für Dokument-Antworten (nicht /api). Die Nonce wird am Request gesetzt,
  //   damit Next-16 sie auf seine eigenen <script>/<style>-Tags anwendet; der
  //   Browser bekommt sie als erzwingenden `Content-Security-Policy`-Header.
  //   `report-uri` bleibt aktiv → Verstöße werden weiterhin an /api/csp-report
  //   geloggt (Coolify), auch im Enforce-Modus.
  //   Vor der Umstellung (2026-06-04) live verifiziert: 0 Verstöße über Shop
  //   (Home/Katalog/Produkt+QR/Instagram), Telegram-Mini-App (/tg, telegram-
  //   web-app.js lädt via strict-dynamic) und Operator (/app).
  //   Rückfall: Header-Name unten zurück auf `Content-Security-Policy-Report-Only`.
  if (!pathname.startsWith("/api")) {
    const nonce = btoa(crypto.randomUUID());
    // Operator-Flächen (/admin, /app) dürfen NIE fremd-geframed werden
    // (Clickjacking). /tg + öffentliche Seiten erlauben Telegram-Framing.
    const strictFrameAncestors = pathname.startsWith("/admin") || pathname.startsWith("/app");
    const localPreview = process.env.NODE_ENV === "development" && process.env.LOCAL_PREVIEW === "1"
      && ["localhost", "127.0.0.1"].includes(req.nextUrl.hostname);
    const csp   = buildCsp(nonce, { strictFrameAncestors, localPreview });
    requestHeaders.set("x-nonce", nonce);
    // Next liest die Nonce aus dem Request-`Content-Security-Policy`-Header
    // (Request-Header werden NICHT vom Browser erzwungen — reine Nonce-Quelle).
    requestHeaders.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("Content-Security-Policy", csp);

    // ── Zusätzliche Security-Header ─────────────────────────────────────
    res.headers.set("X-DNS-Prefetch-Control", "on");
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    const camera = pathname === "/admin/loyalty/scan" || pathname === "/app/loyalty/scan" ? "(self)" : "()";
    res.headers.set("Permissions-Policy", `camera=${camera}, microphone=(), geolocation=(), browsing-topics=()`);
    // /tg wird im Telegram-Web-iframe (https://web.telegram.org) gerendert und
    // ist über CSP `frame-ancestors` geschützt — `X-Frame-Options: SAMEORIGIN`
    // würde Telegram Web blockieren.
    const isTelegramMiniApp = pathname === "/tg" || pathname.startsWith("/tg/");
    if (!isTelegramMiniApp) {
      res.headers.set("X-Frame-Options", strictFrameAncestors ? "DENY" : "SAMEORIGIN");
    }
    if (process.env.NODE_ENV === "production") {
      res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
    }

    // ── Audit-Log für Admin-Datenzugriffe (non-blocking) ──────────────
    if (pathname.startsWith("/admin/kunden/") || pathname.startsWith("/admin/bestellungen/")) {
      const resourceType = pathname.includes("/kunden/") ? "customer" : "order";
      const resourceId = pathname.split("/").pop() ?? "";
      const actorId = req.auth?.user?.id;
      const actorEmail = req.auth?.user?.email;
      import("@/lib/db/audit-log")
        .then(({ auditLog }) =>
          auditLog({
            actorType: "admin",
            actorId: actorId ?? undefined,
            actorEmail: actorEmail ?? undefined,
            action: `${resourceType}.page.read`,
            resourceType: resourceType === "customer" ? "customer" : "order",
            resourceId,
            metadata: { path: pathname },
          })
        )
        .catch(() => {});
    }

    return res;
  }

  // ── Security-Header auch auf API-Antworten ───────────────────────────
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("X-DNS-Prefetch-Control", "on");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
});

export const config = {
  matcher: [
    // Auth-geschützte Bereiche
    "/admin/:path*",
    "/app/:path*",
    "/affiliate/:path*",
    "/login",
    "/api/auth/:path*",
    "/api/produkte/:path*",
    "/api/bilder/:path*",
    "/api/statistiken/:path*",
    "/api/admin/:path*",
    "/api/affiliate/:path*",
    "/api/customer/:path*",
    "/kunde/:path*",
    // Public-Seiten für ?ref=CODE Erkennung
    "/",
    "/katalog/:path*",
    "/kategorien/:path*",
    "/kontakt",
    "/about",
    "/wunschliste",
    // Breite Seiten-Abdeckung für die CSP (Report-Only): ALLE Dokument-Routen
    // außer /api, /_next und Dateien-mit-Endung (Assets). Deckt auch /tg,
    // /warenkorb, /produkt/* etc. ab. API-Auth bleibt über die /api/*-Einträge
    // oben (dieser Eintrag schließt /api bewusst aus).
    "/((?!api/|_next/|.*\\.[^/]+$).*)",
  ],
};
