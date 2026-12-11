/**
 * Instagram-URL-Helper.
 *
 * Aufgaben:
 *   1. extractInstagramUrl(raw)   — User pastet URL oder ganzes <blockquote>-HTML.
 *                                    Extrahiert die kanonische Permalink-URL daraus.
 *   2. isValidInstagramUrl(url)   — Format-Check.
 *   3. instagramShortcode(url)    — Extract shortcode (für Cache-Keys, Analytics).
 */

const INSTAGRAM_URL_RE = /^https?:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv)\/([a-zA-Z0-9_-]+)/i;

/** Kanonisiert eine IG-URL: ohne Query-String, mit Trailing-Slash. */
function canonicalize(matched: string): string {
  const m = matched.match(INSTAGRAM_URL_RE);
  if (!m) return matched;
  const typ       = m[2].toLowerCase().replace("reels", "reel");
  const shortcode = m[3];
  return `https://www.instagram.com/${typ}/${shortcode}/`;
}

/**
 * Extrahiert eine Instagram-Permalink-URL aus:
 *   - einer einfachen URL ("https://www.instagram.com/reel/ABC/...")
 *   - dem kompletten <blockquote class="instagram-media" data-instgrm-permalink="..."> Embed-HTML
 *
 * Returns null wenn nichts erkannt.
 */
export function extractInstagramUrl(raw: string): string | null {
  if (!raw) return null;
  const input = raw.trim();

  // 1. data-instgrm-permalink="..." aus Embed-HTML
  const permaMatch = input.match(/data-instgrm-permalink=["']([^"']+)["']/i);
  if (permaMatch) {
    return canonicalize(permaMatch[1]);
  }

  // 2. Erste Instagram-URL im Text finden (mit oder ohne https://)
  const urlMatch = input.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:p|reel|reels|tv)\/[a-zA-Z0-9_-]+\/?/i);
  if (urlMatch) {
    const withProto = /^https?:\/\//i.test(urlMatch[0]) ? urlMatch[0] : `https://${urlMatch[0]}`;
    return canonicalize(withProto);
  }

  return null;
}

const INSTAGRAM_SHARE_URL_RE =
  /(?:https?:\/\/)?(?:www\.)?instagram\.com\/share\/(?:(?:p|reel|reels|tv)\/)?[a-zA-Z0-9_-]+\/?/i;

/** Extrahiert moderne Instagram-App-Share-Links (z. B. instagram.com/share/reel/...). */
export function extractInstagramShareUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.trim().match(INSTAGRAM_SHARE_URL_RE);
  if (!m) return null;
  const withProto = /^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`;
  return withProto.replace(/^http:\/\//i, "https://");
}

/** True wenn url eine gültige IG-Permalink-URL ist. */
export function isValidInstagramUrl(url: string): boolean {
  return INSTAGRAM_URL_RE.test(url);
}

/** Extrahiert den Shortcode (z.B. "DYsTivPCWiF") aus einer kanonischen URL. */
export function instagramShortcode(url: string): string | null {
  const m = url.match(INSTAGRAM_URL_RE);
  return m ? m[3] : null;
}

/** Type: "p" (post) | "reel" | "tv" */
export function instagramTyp(url: string): "p" | "reel" | "tv" | null {
  const m = url.match(INSTAGRAM_URL_RE);
  if (!m) return null;
  const t = m[2].toLowerCase().replace("reels", "reel");
  return (t as "p" | "reel" | "tv");
}

const INSTAGRAM_URL_IN_TEXT_RE =
  /(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:(?:p|reel|reels|tv)|share(?:\/(?:p|reel|reels|tv))?)\/[a-zA-Z0-9_-]+\/?(?:\?[^\s"'<>]*)?/i;

const LEADING_IG_CMD_RE = /^\/(?:instagram|reels|lenta|ig|лента|инстаграм)(?:@[a-z0-9_]+)?\b/i;

export interface ParsedInstagramBotMessage {
  permalink: string;
  shortcode: string;
  typ: "p" | "reel" | "tv";
  titel: string | null;
}

/**
 * Extrahiert Instagram-Permalink + optionalen Titel aus einer Bot-Nachricht
 * (Text oder Bildunterschrift). Entfernt die URL samt Query-Parametern sowie
 * optionale führende Befehle (/instagram, /ig, /reels) aus dem Titel.
 */
export function parseInstagramBotMessage(raw: string | null | undefined): ParsedInstagramBotMessage | null {
  if (!raw) return null;
  const permalink = extractInstagramUrl(raw);
  if (!permalink) return null;
  const shortcode = instagramShortcode(permalink);
  const typ = instagramTyp(permalink);
  if (!shortcode || !typ) return null;

  // Bei Embed-HTML keinen HTML-Rest als Titel übernehmen.
  const isEmbed = /<blockquote\b/i.test(raw);
  const rest = isEmbed
    ? ""
    : raw
        .replace(LEADING_IG_CMD_RE, " ")
        .replace(INSTAGRAM_URL_IN_TEXT_RE, " ")
        .replace(/\s+/g, " ")
        .trim();

  const titel = rest.length >= 2 ? rest.slice(0, 180) : null;
  return { permalink, shortcode, typ, titel };
}
