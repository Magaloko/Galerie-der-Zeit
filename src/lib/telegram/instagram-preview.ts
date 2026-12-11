import { bildVerarbeiten } from "@/lib/storage/upload";
import { extractInstagramUrl, isValidInstagramUrl } from "@/lib/utils/instagram";

/* ──────────────────────────────────────────────────────────────────────────
 * Automatische Cover- & Titel-Extraktion für Instagram-Links.
 *
 * Holt öffentliche OpenGraph-Metadaten (og:image, og:title) der kanonischen
 * Instagram-URL (Fallback: /embed/captioned/) und speichert das Cover-Bild
 * dauerhaft über bildVerarbeiten() in unserem eigenen Storage, da
 * Instagram-CDN-URLs nach kurzer Zeit ablaufen.
 *
 * SSRF-Schutz:
 *   - Nur kanonische instagram.com/(p|reel|tv)/<shortcode>/ URLs werden geladen.
 *   - Bild-Downloads nur über HTTPS von erlaubten Meta/Instagram-CDN-Hosts.
 *   - Strikte Timeouts + 10-MB-Limit + Content-Type-Prüfung (image/*).
 *   - Fail-open: schlägt der Abruf fehl, wird der Post trotzdem angelegt.
 * ────────────────────────────────────────────────────────────────────────── */

const PREVIEW_USER_AGENT = "GalerieDerZeit/1.0 (+https://galeriederzeit.com)";
const HTML_TIMEOUT_MS = 8_000;
const IMAGE_TIMEOUT_MS = 10_000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_HOST_SUFFIXES = [".cdninstagram.com", ".fbcdn.net", ".instagram.com"];

export interface InstagramAutoPreview {
  thumbnailUrl: string | null;
  titel: string | null;
}

export function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#039;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function readMetaContent(html: string, property: string): string | null {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const forward = new RegExp(
    `<meta[^>]+property=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    "i",
  );
  const reverse = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${escaped}["']`,
    "i",
  );
  const matched = html.match(forward)?.[1] ?? html.match(reverse)?.[1] ?? null;
  return matched ? decodeHtmlEntities(matched) : null;
}

export function extractOgImageUrl(html: string): string | null {
  return readMetaContent(html, "og:image");
}

export function extractEmbedImageUrl(html: string): string | null {
  const embedded = html.match(/class=["'][^"']*EmbeddedMediaImage[^"']*["'][^>]*src=["']([^"']+)["']/i)?.[1]
    ?? html.match(/src=["']([^"']+)["'][^>]*class=["'][^"']*EmbeddedMediaImage[^"']*["']/i)?.[1]
    ?? html.match(/src=["'](https?:\/\/[^"']*(?:cdninstagram\.com|fbcdn\.net)[^"']+)["']/i)?.[1]
    ?? null;
  return embedded ? decodeHtmlEntities(embedded) : null;
}

/**
 * Extrahiert einen sauberen, kurzen Titel aus Instagram og:title / og:description
 * (z. B. `Account on Instagram: "Старейшие украшения..."`).
 */
export function extractInstagramCaptionTitle(html: string): string | null {
  const rawTitle = readMetaContent(html, "og:title") ?? readMetaContent(html, "og:description");
  if (!rawTitle) return null;

  // Typisches IG-Format: `<Name> on Instagram: "<Caption>"`
  const quoted = rawTitle.match(/on Instagram:\s*["«]([\s\S]+?)["»]\s*\.?$/i)?.[1]
    ?? rawTitle.match(/:\s*["«]([\s\S]+?)["»]\s*\.?$/i)?.[1]
    ?? null;
  if (!quoted) return null;

  // Hashtag-Blöcke entfernen, Whitespace normalisieren, sauber kürzen
  const cleaned = quoted
    .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 3) return null;
  return cleaned.length > 140 ? `${cleaned.slice(0, 137).trimEnd()}…` : cleaned;
}

export function isAllowedInstagramMediaUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_IMAGE_HOST_SUFFIXES.some(
      suffix => host.endsWith(suffix) || host === suffix.slice(1),
    );
  } catch {
    return false;
  }
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": PREVIEW_USER_AGENT,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,de;q=0.8",
      },
      signal: AbortSignal.timeout(HTML_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function downloadAndStoreCover(imageUrl: string): Promise<string | null> {
  if (!isAllowedInstagramMediaUrl(imageUrl)) return null;
  try {
    const res = await fetch(imageUrl, {
      headers: { "User-Agent": PREVIEW_USER_AGENT },
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    // Redirect-Ziel nochmals gegen Host-Allowlist prüfen
    if (res.url && !isAllowedInstagramMediaUrl(res.url)) return null;

    const contentType = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) return null;

    const declaredLength = Number.parseInt(res.headers.get("content-length") ?? "", 10);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) return null;

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) return null;

    const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
    const file = new File([new Uint8Array(arrayBuf)], `ig-cover.${ext}`, { type: contentType });
    const stored = await bildVerarbeiten(file);
    return stored.url_medium ?? stored.url;
  } catch (err) {
    console.warn("[ig-preview] cover download failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Löst moderne Instagram-App-Share-Links (https://www.instagram.com/share/...)
 * per Redirect auf den kanonischen Permalink auf (strict instagram.com only).
 */
export async function resolveInstagramShareUrl(shareUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(shareUrl);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== "instagram.com" && host !== "www.instagram.com") return null;
    if (!parsed.pathname.toLowerCase().startsWith("/share/")) return null;

    const res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "manual",
      headers: { "User-Agent": PREVIEW_USER_AGENT },
      signal: AbortSignal.timeout(HTML_TIMEOUT_MS),
    });
    const loc = res.headers.get("location");
    if (loc) {
      const resolved = extractInstagramUrl(loc.startsWith("/") ? `https://www.instagram.com${loc}` : loc);
      if (resolved) return resolved;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Versucht automatisch Cover-Bild + optionalen Titel für eine kanonische
 * Instagram-URL zu laden und das Cover dauerhaft zu speichern.
 */
export async function fetchInstagramAutoPreview(
  permalink: string,
  options: { fetchCover?: boolean; fetchTitle?: boolean } = {},
): Promise<InstagramAutoPreview> {
  const wantCover = options.fetchCover ?? true;
  const wantTitle = options.fetchTitle ?? true;
  if (!isValidInstagramUrl(permalink) || (!wantCover && !wantTitle)) {
    return { thumbnailUrl: null, titel: null };
  }

  let imageUrl: string | null = null;
  let titel: string | null = null;

  const mainHtml = await fetchHtml(permalink);
  if (mainHtml) {
    if (wantCover) imageUrl = extractOgImageUrl(mainHtml);
    if (wantTitle) titel = extractInstagramCaptionTitle(mainHtml);
  }

  // Fallback für Cover: öffentlicher Embed-Endpoint liefert oft ein hochauflösendes Cover
  if (wantCover && !imageUrl) {
    const embedUrl = `${permalink.replace(/\/?$/, "/")}embed/captioned/`;
    const embedHtml = await fetchHtml(embedUrl);
    if (embedHtml) {
      imageUrl = extractEmbedImageUrl(embedHtml);
    }
  }

  const thumbnailUrl = wantCover && imageUrl ? await downloadAndStoreCover(imageUrl) : null;
  return { thumbnailUrl, titel };
}
