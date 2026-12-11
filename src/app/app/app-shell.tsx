"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Package, Plus, Store, Sparkles } from "lucide-react";
import { appSectionTitle } from "@/lib/app-section-title";
import { CommandMenu } from "@/components/layout/command-menu";
import { OrderPeek } from "@/components/layout/order-peek";
import { MODULE_BY_KEY, DEFAULT_MODULE_TABS } from "@/lib/app-modules";
import type { AdminBadgeCounts } from "@/lib/db/dashboard-v2";

/* ──────────────────────────────────────────────────────────────────────────
 * AppShell — mobile Operator-App-Hülle (Amina-/FB-Business-Suite-Stil).
 *
 * Sticky Top-Bar + untere 5-Tab-Leiste: „Сегодня" + „Меню" fix, die 3 mittleren
 * Slots kommen aus den pro-Account-Prefs (middleTabs) über die Modul-Registry.
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * AppShell — Operator-App-Hülle (Top-Bar + untere Tab-Leiste).
 *
 * `fluid`: für eingebettete /admin-Arbeitsflächen → volle Breite.
 * `middleTabs`: Modul-Keys für die 3 mittleren Slots (aus DB-Prefs).
 * `badges`: Live-Counter für Tab-Badges.
 */
export function AppShell({
  children, userName, fluid = false, middleTabs, badges, tabLabels,
}: {
  children:    React.ReactNode;
  userName?:   string | null;
  fluid?:      boolean;
  middleTabs?: string[];
  badges?:     AdminBadgeCounts | null;
  tabLabels?:  Record<string, string>;
}) {
  const pathname = usePathname();
  const initial = (userName ?? "A").charAt(0).toUpperCase();
  const title = appSectionTitle(pathname);
  const ordersBadge = badges?.orders_pending ?? 0;
  const leadsBadge  = badges?.leads_unread ?? 0;

  // Mittlere Tabs aus Prefs → Registry-Einträge (Fallback Default), max 3.
  const mid = (middleTabs && middleTabs.length ? middleTabs : DEFAULT_MODULE_TABS)
    .map(k => MODULE_BY_KEY[k]).filter(Boolean).slice(0, 3);

  const homeActive   = pathname === "/app";
  const hideBottomBar =
    pathname === "/app/produkte/schnell" ||
    pathname === "/app/produkte/neu" ||
    /^\/app\/produkte\/[0-9a-f-]{36}$/i.test(pathname ?? "");
  const isOn = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const middleActive = mid.some(m => isOn(m.href));
  // „Меню" = Catch-all: aktiv bei /app/menu UND jeder Sektion, die kein Tab ist.
  const menuActive   = !homeActive && !middleActive;

  type Tab = { href: string; label: string; icon: React.ElementType; active: boolean; badge?: number };
  const tabs: Tab[] = [
    { href: "/app", label: "Today", icon: Home, active: homeActive },
    ...mid.map((m): Tab => ({
      href: m.href, label: tabLabels?.[m.key] ?? m.shortLabel ?? m.label, icon: m.icon, active: isOn(m.href),
      badge: m.badgeKey && badges ? badges[m.badgeKey] : undefined,
    })),
    { href: "/app/menu", label: "Menu", icon: LayoutGrid, active: menuActive },
  ];

  return (
    // Äußerer Wrapper trägt den Paper-Hintergrund über die VOLLE Breite —
    // sonst zeigt sich auf iPad/Desktop neben der max-w-md-Spalte der dunkle
    // espresso <body>-Hintergrund. Innen wird die Spalte zentriert (außer fluid).
    <div className="min-h-[100dvh] overflow-x-clip" style={{ background: "var(--color-paper)" }}>
    <div className={`min-h-[100dvh] w-full flex flex-col ${fluid ? "" : "mx-auto max-w-md"}`} style={{ background: "var(--color-paper)" }}>
      {/* Top-Bar — Kontext-Titel + einheitliche Icon-Buttons; auf Сегодня zusätzlich Schnell-Chips */}
      <header className="app-bar sticky top-0 z-20 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <Link href="/app/einstellungen" className="app-avatar" aria-label="Settings" title="Settings">
            {initial}
          </Link>
          <p className="app-bar__title flex-1 min-w-0 truncate whitespace-nowrap">
            {title}
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href="/app/assistent"
              className="inline-flex items-center justify-center w-9 h-9 border transition-colors hover:bg-[var(--color-paper-warm)]"
              style={{
                borderRadius: "var(--radius-app)",
                background: pathname === "/app/assistent" ? "var(--color-coral)" : "transparent",
                borderColor: pathname === "/app/assistent" ? "var(--color-coral)" : "var(--color-line)",
                color: pathname === "/app/assistent" ? "#fff" : "var(--color-coral)",
              }}
              title="AI Assistant"
              aria-label="AI Assistant"
            >
              <Sparkles className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </Link>
            <Link
              href="/katalog"
              className="inline-flex items-center justify-center w-9 h-9 border transition-colors hover:bg-[var(--color-paper-warm)]"
              style={{
                borderRadius: "var(--radius-app)",
                background: "transparent",
                borderColor: "var(--color-line)",
                color: "var(--color-ink-soft)",
              }}
              title="Open Catalog"
              aria-label="Open Catalog"
            >
              <Store className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </Link>
            <CommandMenu />
          </div>
          <OrderPeek />
        </div>

        {homeActive && (
          <div className="app-quickchips mt-3">
            <Link href="/app/produkte/neu" className="app-quickchip">
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} /> Add Product
            </Link>
            <Link href="/app/produkte" className="app-quickchip">
              <Package className="w-3.5 h-3.5" strokeWidth={2} /> Products
            </Link>
            <Link
              href="/app/bestellungen"
              className="app-quickchip"
              aria-label={ordersBadge > 0 ? `Orders, ${ordersBadge} new` : "Orders"}
            >
              Orders
              {ordersBadge > 0 && <span className="app-badge" aria-hidden>{ordersBadge > 9 ? "9+" : ordersBadge}</span>}
            </Link>
            <Link
              href="/app/leads"
              className="app-quickchip"
              aria-label={leadsBadge > 0 ? `Leads, ${leadsBadge} new` : "Leads"}
            >
              Leads
              {leadsBadge > 0 && <span className="app-badge" aria-hidden>{leadsBadge > 9 ? "9+" : leadsBadge}</span>}
            </Link>
          </div>
        )}
      </header>

      {/* Inhalt — Spacer = Tab-Bar-Höhe inkl. Safe-Area (statt fixem pb-24,
          das auf Notch-Geräten knapp wird). fluid → eigene Paddings für
          eingebettete /admin-Seiten (die sonst auf das Layout-Padding bauen). */}
      <main
        className={`flex-1 w-full min-w-0 overflow-x-clip ${fluid ? "px-4 md:px-6 py-4 md:py-5" : ""}`}
        style={{
          paddingBottom: hideBottomBar
            ? "env(safe-area-inset-bottom, 0px)"
            : "calc(72px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        {children}
      </main>

      {/* Untere Tab-Bar — bei /app/produkte/schnell ausgeblendet für vollen 3-Step-Wizard-Platz */}
      {!hideBottomBar && (
        <nav
          className={`app-tabbar fixed bottom-0 inset-x-0 z-30 mx-auto flex items-stretch justify-around ${fluid ? "" : "max-w-md"}`}
          style={{ paddingTop: 8, paddingBottom: "calc(max(10px, env(safe-area-inset-bottom)) + 4px)" }}
          aria-label="Navigation"
        >
          {tabs.map(({ href, label, icon: Icon, active, badge }) => (
              <Link
                key={href}
                href={href}
                className={`app-tab${active ? " app-tab--active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span className="app-tab__pill relative">
                  <Icon className="w-[22px] h-[22px]" strokeWidth={1.7} />
                  {badge != null && badge > 0 && (
                    <span className="app-badge" style={{ position: "absolute", top: -6, right: -6 }}>
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </span>
                <span className="app-tab__label">{label}</span>
              </Link>
          ))}
        </nav>
      )}
    </div>
    </div>
  );
}
