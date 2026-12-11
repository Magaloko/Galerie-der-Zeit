import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { getAdminView, resolvePostLoginTarget } from "@/lib/admin-view";

/* ──────────────────────────────────────────────────────────────────────────
 * /post-login
 *
 * Zwischenstopp nach erfolgreichem signIn(). Liest die jetzt verfügbare
 * Session (Cookie wurde im vorherigen Request gesetzt) und routet je nach
 * Rolle zum richtigen Dashboard. Admins behalten sichere Operator-Fallbacks;
 * sonst gilt ihre gespeicherte Ansicht. Unbekannte Rollen landen auf /.
 *
 * Diese Route hat KEINEN UI-Inhalt — sie redirected serverseitig und der
 * Browser sieht nur eine 307-Response.
 * ────────────────────────────────────────────────────────────────────────── */

export const dynamic = "force-dynamic";

export default async function PostLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const requestedFallback = typeof sp.fallback === "string" ? sp.fallback : null;
  const session = await auth();

  if (!session?.user) {
    // Cookie nicht gesetzt → zurück zum Login
    redirect("/login?error=session");
  }

  const view = await getAdminView();
  redirect(resolvePostLoginTarget(session.user.role, requestedFallback, view));
}
