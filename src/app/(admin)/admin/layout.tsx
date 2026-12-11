import { auth } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminBell }    from "@/components/layout/admin-bell";
import { CommandMenu }  from "@/components/layout/command-menu";
import { OrderPeek }    from "@/components/layout/order-peek";
import { AuthSessionProvider } from "@/components/layout/session-provider";
import { ungeleseneCount }    from "@/lib/notifications/lead-notify";
import { adminBadgeCounts }   from "@/lib/db/dashboard-v2";
import type { Metadata } from "next";
import './classic-admin.css';

export const metadata: Metadata = {
  title: {
    default: "Admin",
    template: "%s | Admin · Galerie der Zeit",
  },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-seitige Auth + Rollen-Prüfung (zusätzlich zur Middleware).
  // Nur admin/superadmin/affiliate dürfen ins Admin-Backend; alle anderen
  // (customer, unauthentifiziert) werden zum Login geschickt.
  const session = await auth();
  if (!session) redirect("/login");
  const rolle = session.user?.role;
  if (rolle !== "admin" && rolle !== "superadmin") {
    if (rolle === "customer")  redirect("/kunde");
    if (rolle === "affiliate") redirect("/affiliate");
    redirect("/login");
  }

  // /admin ist seit der /app-Migration immer die Klassik-Ansicht (Sidebar).
  // App-Operatoren nutzen echte /app/*-Routen; der frühere Cookie-Embed
  // (AppShell um /admin-Seiten) ist dadurch obsolet und entfernt.
  // Live-Badges für Sidebar (alle 6 Counts parallel, 30s gecached)
  const [inboxCount, badges] = await Promise.all([
    ungeleseneCount().catch(() => 0),
    adminBadgeCounts().catch(() => undefined),
  ]);

  return (
    <AuthSessionProvider session={session}>
      <div className="classic-admin-shell min-h-screen">
        {/* Sidebar */}
        <AdminSidebar
          userName={session.user?.name}
          userEmail={session.user?.email}
          inboxCount={inboxCount}
          badges={badges}
        />

        {/* Hauptinhalt – Sidebar-Offset nur ab md (auf Mobile ist Sidebar ein Drawer) */}
        <div className="md:ml-64 flex flex-col min-h-screen">
          {/* Top Bar */}
          <header
            className="classic-admin-topbar sticky top-0 z-20 px-3 md:px-8"
          >
            <div className="flex min-h-16 items-center justify-between gap-2 pl-12 md:pl-0">
              <div id="admin-page-title" className="min-w-0 truncate" />
              <div className="classic-admin-tools flex items-center gap-1 sm:gap-3 shrink-0">
                <Link
                  href="/admin/assistent"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-full transition-colors hover:opacity-85"
                  style={{
                    background: "color-mix(in srgb, var(--color-coral) 10%, var(--color-paper-warm))",
                    borderColor: "color-mix(in srgb, var(--color-coral) 40%, var(--color-line))",
                    color: "var(--color-coral)",
                  }}
                  title="Admin Assistant"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Assistant</span>
                </Link>
                <CommandMenu />
                <OrderPeek />
                <AdminBell />
                <div
                  className="hidden sm:block text-xs font-medium"
                  style={{ letterSpacing: 0, color: "var(--color-ink-mute)" }}
                >
                  {new Date().toLocaleDateString("en-US", {
                    weekday: "long",
                    day:     "numeric",
                    month:   "long",
                    year:    "numeric",
                  })}
                </div>
              </div>
            </div>
          </header>

          {/* Seiteninhalt */}
          <main className="flex-1 min-w-0 px-4 md:px-8 py-4 md:py-6" style={{ color: "var(--color-ink)" }}>
            {children}
          </main>
        </div>
      </div>
    </AuthSessionProvider>
  );
}
