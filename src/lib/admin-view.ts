import { cookies } from "next/headers";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin-View-Preference
 *
 * Zwei Operator-Ansichten teilen sich die gleichen Module:
 *   • "app"     — mobile-first App-Shell unter /app (Default, Bottom-Tabs)
 *   • "classic" — klassisches Desktop-Admin unter /admin (Sidebar)
 *
 * Cookie  : gdt_admin_view
 * Default : "app"  → wenn Cookie fehlt, gilt App-Ansicht.
 *
 * Telegram-Mini-App (/tg) ist davon UNberührt.
 * ────────────────────────────────────────────────────────────────────────── */

export type AdminView = "app" | "classic";

export const ADMIN_VIEW_COOKIE = "gdt_admin_view";
export const ADMIN_VIEW_DEFAULT: AdminView = "app";

/** Home-Pfad pro Ansicht — was Login-Redirects / Toggles ansteuern. */
export const ADMIN_VIEW_HOME: Record<AdminView, string> = {
  app:     "/app",
  classic: "/admin",
};

export function parseAdminView(value: string | undefined | null): AdminView {
  return value === "classic" ? "classic" : ADMIN_VIEW_DEFAULT;
}

export function isSafeOperatorPath(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return false;
  }
  const path = value.split(/[?#]/, 1)[0];
  return path === "/admin" || path.startsWith("/admin/")
      || path === "/app" || path.startsWith("/app/");
}

export function operatorCallbackFromReferer(value: string | null): string | null {
  if (!value) return null;
  try {
    const callback = new URL(value).searchParams.get("callbackUrl");
    return isSafeOperatorPath(callback) ? callback : null;
  } catch {
    return null;
  }
}

export function resolvePostLoginTarget(
  role: string | null | undefined,
  fallback: unknown,
  view: AdminView,
): string {
  if (role === "affiliate") return "/affiliate";
  if (role === "customer") return "/kunde";
  if (role === "admin" || role === "superadmin") {
    return isSafeOperatorPath(fallback) ? fallback : ADMIN_VIEW_HOME[view];
  }
  return "/";
}

/** Liest die aktuelle Operator-View aus Cookies (Server). */
export async function getAdminView(): Promise<AdminView> {
  const c = await cookies();
  return parseAdminView(c.get(ADMIN_VIEW_COOKIE)?.value);
}
