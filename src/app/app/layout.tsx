import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { AuthSessionProvider } from "@/components/layout/session-provider";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:  "Galerie der Zeit · Operator App",
  robots: { index: false, follow: false },
};

/* ──────────────────────────────────────────────────────────────────────────
 * /app — eigenständige mobile Operator-App (Amina-/FB-Business-Suite-Stil).
 *
 * Gleiche serverseitige Rollen-Prüfung wie /admin (admin|superadmin), sonst
 * Redirect. Hülle = AppShell (Top-Bar + untere Tab-Bar). Unterseiten leben
 * teils hier (Сегодня, Меню), teils verlinken sie in die /admin-Seiten.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Gleiche App + gleiches Icon für alle: /app ist der Operator-Einstieg
  // (Kacheln). Wer KEIN Admin ist, wird nicht auf einen Operator-Login
  // geschickt, sondern auf die passende Heimat — Gäste/Kunden → Shop,
  // Affiliates → Partner-Bereich. So startet dieselbe installierte PWA für
  // jeden sinnvoll.
  const session = await auth();
  if (!session || (session.user?.role !== "admin" && session.user?.role !== "superadmin")) {
    if (session?.user?.role === "affiliate") redirect("/affiliate");
    redirect("/");
  }

  // Die App-Hülle (AppShell) liegt in den Route-Group-Layouts darunter:
  //   (today)   → schmale Spalte (Сегодня, Меню)
  //   (modules) → volle Breite (gespiegelte /admin-Module unter /app)
  return <AuthSessionProvider session={session}>{children}</AuthSessionProvider>;
}
