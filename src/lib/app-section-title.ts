import { APP_MODULES } from "@/lib/app-modules";

/**
 * Derive the section title for the /app top bar from the pathname.
 * Home -> "Today", Menu -> "Menu", otherwise longest matching module prefix,
 * fallback "Galerie".
 */
export function appSectionTitle(pathname: string): string {
  if (pathname === "/app") return "Today";
  if (pathname === "/app/menu" || pathname.startsWith("/app/menu/")) return "Menu";
  let best: { href: string; label: string } | null = null;
  for (const m of APP_MODULES) {
    if (pathname === m.href || pathname.startsWith(m.href + "/")) {
      if (!best || m.href.length > best.href.length) best = m;
    }
  }
  return best?.label ?? "Galerie";
}
