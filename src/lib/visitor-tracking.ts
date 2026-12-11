/** Shared browser/server rules. Never persist query strings, fragments or private routes. */
export const VISITOR_KEY = "gdt_analytics_visitor";
export const SESSION_KEY = "gdt_analytics_session";
export const ANALYTICS_CONSENT_VERSION = 3;
const IDLE_MS = 30 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function analyticsPath(value: string): string | null {
  const raw = value.split(/[?#]/, 1)[0];
  if (/%(?:2f|5c|3f|23)/i.test(raw)) return null;
  let path: string;
  try { path = decodeURIComponent(raw); } catch { return null; }
  if (!path.startsWith("/") || path.startsWith("//") || /[%\\\s]/.test(path)
      || path.split("/").some(part => part === "." || part === "..")) return null;
  if (path === "/" || path === "/links" || path === "/tg") return path;
  const publicRoots = ["katalog", "kategorien", "about", "kontakt", "dostavka", "dostupnye", "instagram", "journal", "brand", "lp", "quiz", "warenkorb", "wunschliste"];
  const telegramRoots = ["produkt", "dostupnye", "instagram", "kontakt", "cart", "wunschliste"];
  const parts = path.split("/");
  if (publicRoots.includes(parts[1]) || (parts[1] === "tg" && telegramRoots.includes(parts[2]))) return path.slice(0, 400);
  return null;
}

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const c = JSON.parse(localStorage.getItem("vm_cookie_consent") ?? "null");
    return c?.version === ANALYTICS_CONSENT_VERSION && c.analytics === true && typeof c.entschieden_am === "string" && !!c.entschieden_am;
  } catch { return false; }
}

export interface TrackingIdentity { visitor_id: string; session_id: string }

export function trackingIdentity(): TrackingIdentity | null {
  if (!hasAnalyticsConsent()) return null;
  try {
    let visitor = localStorage.getItem(VISITOR_KEY);
    if (!visitor || !UUID.test(visitor)) {
      visitor = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, visitor);
    }
    let stored;
    try { stored = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null"); }
    catch { stored = null; }
    const now = Date.now();
    const session = typeof stored?.id === "string" && UUID.test(stored.id)
      && Number.isFinite(stored.last) && now >= stored.last && now - stored.last < IDLE_MS
      ? stored.id as string : crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, JSON.stringify({ id: session, last: now }));
    return { visitor_id: visitor, session_id: session };
  } catch {
    // No shared "anon" ID: blocked storage must not merge unrelated visitors.
    return null;
  }
}

export function clearTrackingIdentity(): void {
  try {
    localStorage.removeItem(VISITOR_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem("gdt_tracking_session");
  } catch { /* Storage may be unavailable. */ }
}

export function referrerSource(value: string): string {
  if (/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(value)) return value.toLowerCase().slice(0, 200);
  try { return new URL(value).hostname.slice(0, 200); }
  catch { return "direct"; }
}
