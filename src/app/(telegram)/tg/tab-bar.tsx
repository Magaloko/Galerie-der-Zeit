"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, Heart, ShoppingBag, User, Inbox, Package, Shield, MessageCircle, Film,
} from "lucide-react";
import { useCart } from "@/lib/cart";
import { haptic } from "./fx";

/* ──────────────────────────────────────────────────────────────────────────
 * MiniAppTabBar — role-aware Bottom-Navigation.
 *
 * Liest beim Mount /api/telegram/whoami um die Rolle zu ermitteln. Bis
 * Antwort da ist, rendert nur die guest-Tabs (Standard). Nach Rolle-
 * Detection wechselt das Tab-Set:
 *
 *  - admin/manager: Inbox · Заказы · Каталог · Профиль
 *  - customer:      Каталог · Избранное · Корзина · Профиль
 *  - guest:         Каталог · Избранное · Корзина · Профиль (Profil hat
 *                   Link-Account-Form)
 *
 * Hinweis: TabBar lebt im (telegram)/layout.tsx, AUßERHALB von AuthGate
 * (das ist pro Page). Daher kommt das Identity NICHT via Context, sondern
 * per HTTP-Cookie über /api/telegram/whoami (das Cookie wird beim ersten
 * Page-Load vom AuthGate gesetzt).
 * ────────────────────────────────────────────────────────────────────────── */

type Role = "admin" | "customer" | "guest";

interface Tab {
  href:    string;
  label:   string;
  icon:    React.ElementType;
  isActive: (p: string) => boolean;
}

// Shop-Modus: 5 Tabs mit «Лента» (Instagram-Bibliothek) direkt neben Каталог.
// «Контакт» bleibt im Profil sowie auf jeder Produkt- und Reel-Karte erreichbar.
const TABS_GUEST_CUSTOMER: Tab[] = [
  { href: "/tg",             label: "Catalog", icon: Home,        isActive: p => p === "/tg" || p.startsWith("/tg/produkt") },
  { href: "/tg/instagram",   label: "Feed",    icon: Film,        isActive: p => p.startsWith("/tg/instagram") },
  { href: "/tg/wunschliste", label: "Saved",   icon: Heart,       isActive: p => p.startsWith("/tg/wunschliste") },
  { href: "/tg/cart",        label: "Cart",    icon: ShoppingBag, isActive: p => p.startsWith("/tg/cart") },
  { href: "/tg/profil",      label: "Profile", icon: User,        isActive: p => p.startsWith("/tg/profil") || p.startsWith("/tg/orders") },
];

// Schaufenster-Modus: kein Korzina-Tab, dafür «Feed» + «Contact».
const TABS_GUEST_CUSTOMER_SCHAUFENSTER: Tab[] = [
  { href: "/tg",             label: "Catalog", icon: Home,          isActive: p => p === "/tg" || p.startsWith("/tg/produkt") },
  { href: "/tg/instagram",   label: "Feed",    icon: Film,          isActive: p => p.startsWith("/tg/instagram") },
  { href: "/tg/wunschliste", label: "Saved",   icon: Heart,         isActive: p => p.startsWith("/tg/wunschliste") },
  { href: "/tg/kontakt",     label: "Contact", icon: MessageCircle, isActive: p => p.startsWith("/tg/kontakt") },
  { href: "/tg/profil",      label: "Profile", icon: User,          isActive: p => p.startsWith("/tg/profil") || p.startsWith("/tg/orders") },
];

const TABS_ADMIN: Tab[] = [
  { href: "/tg/admin",         label: "Admin",   icon: Shield,  isActive: p => p === "/tg/admin" },
  { href: "/tg/admin/inbox",   label: "Inbox",   icon: Inbox,   isActive: p => p.startsWith("/tg/admin/inbox") },
  { href: "/tg/admin/orders",  label: "Orders",  icon: Package, isActive: p => p.startsWith("/tg/admin/orders") },
  { href: "/tg",               label: "Catalog", icon: Home,    isActive: p => p === "/tg" || p.startsWith("/tg/produkt") },
  { href: "/tg/instagram",     label: "Feed",    icon: Film,    isActive: p => p.startsWith("/tg/instagram") },
];

export function MiniAppTabBar({ kaufenAktiv = true }: { kaufenAktiv?: boolean }) {
  const pathname  = usePathname();
  const [role, setRole] = useState<Role>("guest");
  const [vip, setVip] = useState(false);
  const [hasTg, setHasTg] = useState(false);
  const cartCount = useCart(s => s.items.reduce((acc, i) => acc + i.menge, 0));

  // Nur im echten Telegram-WebView blendet der native MainButton ein. Dort
  // würde unsere Tab-Bar mit ihm kollidieren (zwei Bottom-Leisten). Im Browser-
  // Fallback gibt es keinen MainButton → Tab-Bar muss bleiben.
  useEffect(() => { setHasTg(!!window.Telegram?.WebApp); }, []);

  // Recheck on navigation and successful same-page authentication.
  // x-tg-id: aktuelle Telegram-User-ID mitsenden, damit der Server ein an einen
  // ANDEREN Nutzer gebundenes (z.B. geerbtes Admin-) Cookie erkennt und auf
  // Gast herabstuft (geteilter Cookie-Jar bei Multi-Account-Geräten).
  useEffect(() => {
    let aborted = false;
    let request = 0;
    const refreshIdentity = () => {
      const currentRequest = ++request;
      const tgId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
      const headers: Record<string, string> = {};
      if (tgId != null) headers["x-tg-id"] = String(tgId);
      fetch("/api/telegram/whoami", { credentials: "include", headers, cache: "no-store" })
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          if (aborted || currentRequest !== request) return;
          if (!d) { setRole("guest"); setVip(false); return; }
          // Bei Mismatch/Guest IMMER auf guest zurückfallen (nicht nur hochstufen).
          setRole(d.role === "admin" || d.role === "customer" ? d.role : "guest");
          setVip(d.role === "customer" && d.vip === true);
        })
        .catch(() => { if (!aborted && currentRequest === request) { setRole("guest"); setVip(false); } });
    };
    window.addEventListener("gdt:tg-authenticated", refreshIdentity);
    refreshIdentity();
    return () => { aborted = true; window.removeEventListener("gdt:tg-authenticated", refreshIdentity); };
  }, [pathname]);  // re-check beim Navigieren (z.B. nach claim-success)

  const baseTabs =
    role === "admin"
      ? TABS_ADMIN
      : kaufenAktiv
        ? TABS_GUEST_CUSTOMER
        : TABS_GUEST_CUSTOMER_SCHAUFENSTER;
  // This entry is only navigation. The page/action always authorize again.
  const tabs: Tab[] = role === "customer" && vip
    ? [...baseTabs.slice(0, 1), { href: "/tg/vip", label: "VIP", icon: Heart, isActive: p => p.startsWith("/tg/vip") }, ...baseTabs.slice(1)]
    : baseTabs;

  // MainButton-Screens: Produktdetail (immer MainButton) und Warenkorb mit
  // Inhalt (MainButton „Оплатить"). Dort Tab-Bar ausblenden, damit der native
  // MainButton sie nicht überlagert. Produktdetail hat den nativen Back-Button,
  // der Warenkorb einen „Каталог"-Link oben — der Weg zurück bleibt erhalten.
  const mainButtonScreen =
    pathname.startsWith("/tg/produkt") ||
    (pathname.startsWith("/tg/cart") && cartCount > 0);
  const focusedEditorScreen = /^\/tg\/admin\/produkte\/[^/]+(?:\/instagram)?\/?$/.test(pathname);
  if (focusedEditorScreen) return null;
  if (hasTg && mainButtonScreen) return null;

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 flex items-stretch justify-around"
      style={{
        background:    "var(--tg-theme-secondary-bg-color, #fff)",
        borderTop:     "1px solid var(--color-line)",
        paddingTop:    8,
        paddingBottom: "calc(max(8px, env(safe-area-inset-bottom)) + 4px)",
      }}
      aria-label="Mini-App Navigation"
    >
      {tabs.map(({ href, label, icon: Icon, isActive }) => {
        const active = isActive(pathname);
        const isCart = href === "/tg/cart";
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            onClick={() => { if (!active) haptic("light"); }}
            className="relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5"
            style={{
              touchAction:             "manipulation",
              WebkitTapHighlightColor: "transparent",
              minHeight:               48,
              userSelect:              "none",
            }}
            aria-current={active ? "page" : undefined}
          >
            <span className="relative">
              <Icon
                className="w-[22px] h-[22px]"
                style={{
                  color: active
                    ? (role === "admin" ? "var(--tg-app-text)" : "var(--color-coral)")
                    : (role === "admin" ? "var(--tg-app-label)" : "var(--tg-theme-hint-color, var(--color-ink-mute))"),
                }}
              />
              {isCart && cartCount > 0 && (
                <span
                  className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 text-[10px] font-medium flex items-center justify-center"
                  style={{
                    background:   "var(--color-coral)",
                    color:        "#fff",
                    borderRadius: 999,
                  }}
                >
                  {cartCount > 9 ? "9+" : cartCount}
                </span>
              )}
            </span>
            <span
              className={role === "admin" ? "max-w-full truncate text-[11px] font-semibold" : "max-w-full truncate text-[9px] uppercase font-medium"}
              style={{
                letterSpacing: role === "admin" ? "normal" : "0.12em",
                borderBottom: role === "admin" && active ? "2px solid var(--color-coral)" : undefined,
                color: active
                  ? (role === "admin" ? "var(--tg-app-text)" : "var(--color-coral)")
                  : (role === "admin" ? "var(--tg-app-label)" : "var(--tg-theme-hint-color, var(--color-ink-mute))"),
              }}
            >
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
