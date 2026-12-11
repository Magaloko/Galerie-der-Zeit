import Link from "next/link";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { TelegramAuthGate } from "../auth-gate";
import { AdminNotAllowed } from "./_ui";
import { adminBadgeCounts, type AdminBadgeCounts } from "@/lib/db/dashboard-v2";
import {
  telegramDailyRevenue,
  telegramAdminTileCounts,
  EMPTY_TELEGRAM_TILE_COUNTS,
} from "@/lib/db/telegram-operations";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import { MODULE_BY_KEY } from "@/lib/app-modules";
import { resolveTelegramAdminMenu, type TelegramAdminMenuItem } from "@/lib/telegram/admin-menu";
import { Shield, LockKeyhole, ChevronRight, Camera, ClipboardCheck, Send, Inbox, ListTodo, Package, Gem, ShoppingBag, Wallet, Film } from "lucide-react";
import { AdminWorkChart } from "./work-chart";
import { TodayFeed } from "@/components/dashboard/today-feed";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:  "Админ · Mini-App",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/admin — Voll-gruppiertes Admin-Menü (spiegelt die Web-Sidebar).
 *
 * Jedes Item ist entweder:
 *  - native (eigene /tg/admin/* Mini-App-Seite) → interner Link
 *  - unavailable (noch keine native Seite) → sichtbar, aber nicht anklickbar
 *
 * Live-Badges aus adminBadgeCounts (30s gecached).
 * ────────────────────────────────────────────────────────────────────────── */

export default async function TgAdminHome() {
  const session = await getWebAppSession();
  if (!session || session.role !== "admin") {
    return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  }

  const [badges, today, tileCounts, prefs, activeKeys, menuConfig] = await Promise.all([
    adminBadgeCounts({ strict: true }).catch(() => null),
    telegramDailyRevenue().catch(() => null),
    telegramAdminTileCounts().catch(() => null),
    getOperatorPreferences(session.subjectId).catch(() => null),
    aktiveModulKeys(),
    getOperatorMenuConfig().catch(() => null),
  ]);
  const b = badges ?? {
    orders_pending: 0, b2b_pending: 0, leads_unread: 0, kontakt_neu: 0,
    crm_tasks_today: 0, auszahlungen_pending: 0,
  };
  const t = tileCounts ?? EMPTY_TELEGRAM_TILE_COUNTS;
  const inboxCount = b.leads_unread + b.kontakt_neu;
  const dailyTiles: Array<{
    label: string;
    href: string;
    icon: React.ElementType;
    tone: "blue" | "green" | "coral" | "purple";
    count?: number;
    urgent?: boolean;
  }> = [
    { label: "Входящие", href: "/tg/admin/inbox", icon: Inbox, tone: "blue", count: inboxCount, urgent: true },
    { label: "Заказы", href: "/tg/admin/orders", icon: ShoppingBag, tone: "green", count: b.orders_pending, urgent: true },
    { label: "Товары", href: "/tg/admin/produkte", icon: Package, tone: "coral", count: t.active_products, urgent: false },
    { label: "Задачи", href: "/tg/admin/tasks", icon: ListTodo, tone: "green", count: b.crm_tasks_today, urgent: true },
    { label: "Канал", href: "/tg/admin/kanal", icon: Send, tone: "purple" },
    { label: "На проверку", href: "/tg/admin/produkte?status=entwurf", icon: ClipboardCheck, tone: "blue", count: t.draft_products, urgent: true },
    { label: "VIP-запросы", href: "/tg/admin/vip", icon: Gem, tone: "purple", count: t.vip_open, urgent: true },
    {
      label: "Лента",
      href: "/tg/admin/instagram",
      icon: Film,
      tone: "coral",
      count: t.ig_uncategorized > 0 ? t.ig_uncategorized : t.ig_total,
      urgent: t.ig_uncategorized > 0,
    },
  ];
  const view = prefs?.view_style ?? "tiles";
  const quickKeys = new Set(["bestellungen", "produkte", "leads", "crm-tasks"]);
  const groups = resolveTelegramAdminMenu(activeKeys, menuConfig, prefs?.hidden_modules ?? [])
    .map(group => ({ ...group, module: group.module.filter(item => item.kind === "native" && !quickKeys.has(item.key)) }))
    .filter(group => group.module.length > 0);

  return (
    <TelegramAuthGate>
      <main className="tg-admin-home p-3 space-y-3 pb-8">
        {/* Header + Today KPIs */}
        <header>
          <p className="flex items-center gap-2 text-xs font-medium mb-1"
             style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}>
            <Shield className="w-3 h-3" /> Админ-панель
          </p>
          <h1 style={{ fontFamily: "var(--font-sans)", fontWeight: 600, fontSize: 22, color: "var(--tg-app-text)", lineHeight: 1.2 }}>
            Управление
          </h1>
        </header>

        <div className="tg-create-row">
          <Link href="/tg/admin/produkte/neu" className="tg-admin-create tg-admin-create-compact">
            <span className="tg-create-illustration tg-create-illustration-sm">
              <Camera className="h-5 w-5" aria-hidden="true" />
              <span aria-hidden="true">+</span>
            </span>
            <span className="tg-create-copy">
              <strong>Добавить товар</strong>
              <small>Фото и цена</small>
            </span>
          </Link>

          <Link href="/tg/admin/instagram?new=1" className="tg-admin-create-secondary tg-admin-create-compact">
            <span className="tg-create-illustration tg-create-illustration-sm tg-create-illustration-secondary">
              <Film className="h-5 w-5" aria-hidden="true" />
              <span aria-hidden="true">+</span>
            </span>
            <span className="tg-create-copy">
              <strong>Добавить рилс</strong>
              <small>В ленту IG</small>
            </span>
          </Link>
        </div>

        <nav aria-label="Ежедневная работа" className="tg-visual-nav">
          {dailyTiles.map(({ label, href, icon: Icon, tone, count, urgent }) => (
            <Link key={href} href={href} className="tg-editor-card tg-visual-nav-item" data-tone={tone}>
              <span className="tg-nav-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="tg-nav-label">{label}</span>
              {count != null && count > 0 && (
                <span
                  className="tg-nav-badge"
                  data-urgent={urgent ? "true" : "false"}
                  aria-label={urgent ? `Требует внимания: ${count}` : `Всего: ${count}`}
                >
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {/* „Сегодня" — was ansteht + Активность (geteilte Sektion) */}
        <section className="space-y-2.5">
          <p className="text-sm font-medium px-1"
             style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}>
            Сегодня
          </p>
          <TodayFeed navigationContext="telegram" />
        </section>

        <details className="tg-editor-card p-4">
          <summary className="min-h-11 cursor-pointer text-base font-semibold">Показатели</summary>
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <Kpi icon={Wallet} label="Оплачено сегодня · Алматы" value={today === null ? "Нет данных" : today.length ? today.map(row => `${(Number(row.total_cents) / 100).toLocaleString("ru-RU")} ${row.waehrung}`).join(" · ") : "—"} />
            <Kpi icon={ShoppingBag} label="Заказов в работе" value={badges ? String(b.orders_pending) : "Нет данных"} coral={b.orders_pending > 0} />
          </div>
          <AdminWorkChart counts={badges} />
        </details>

        {/* Grouped menu, driven by the same Operator menu settings as /app. */}
        <details className="tg-editor-card p-4">
          <summary className="min-h-11 cursor-pointer text-base font-semibold">Ещё разделы</summary>
          <a className="tg-editor-chip my-3 flex min-h-11 items-center px-4" href="/api/telegram/admin/sales-export" download>Оплаченные заказы · Excel CSV</a>
          <p className="text-sm mb-3" style={{ color: "var(--tg-app-label)" }}>Суммы заказов по валютам; возвраты указаны в статусе. Не является отчётом о чистой прибыли.</p>
        {groups.map(g => (
          <section key={g.key} className="space-y-2.5">
            <p className="text-sm font-medium px-1"
               style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}>
              {g.label}
            </p>
            {view === "list" ? (
              <div className="space-y-2">
                {g.module.map(it => <MenuListRow key={it.key} item={withBadge(it, b)} />)}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {g.module.map(it => <MenuTile key={it.key} item={withBadge(it, b)} />)}
              </div>
            )}
          </section>
        ))}

        </details>
      </main>
    </TelegramAuthGate>
  );
}

function Kpi({ label, value, coral, icon: Icon }: { label: string; value: string; coral?: boolean; icon: React.ElementType }) {
  return (
    <div className="tg-visual-kpi" style={{
      background: "var(--tg-app-surface)",
      border:     "1px solid var(--tg-app-border)",
      borderLeft: coral ? "3px solid var(--color-coral)" : "1px solid var(--tg-app-border)",
    }}>
      <Icon className="h-4 w-4" aria-hidden="true" style={{ color: "var(--tg-admin-accent-text)" }} />
      <p className="tg-kpi-label font-medium"
         style={{ color: "var(--tg-app-label)" }}>
        {label}
      </p>
      <p className="tg-kpi-value font-semibold" style={{ fontSize: 22, color: "var(--tg-app-text)", lineHeight: 1.2 }}>
        {value}
      </p>
    </div>
  );
}

type NavItem = TelegramAdminMenuItem & {
  icon: React.ElementType;
  badge?: number;
};

function withBadge(item: TelegramAdminMenuItem, badges: AdminBadgeCounts): NavItem {
  const appModule = MODULE_BY_KEY[item.key];
  return {
    ...item,
    icon: appModule?.icon ?? Shield,
    badge: item.badgeKey ? badges[item.badgeKey] : undefined,
  };
}

function MenuTile({ item }: { item: NavItem }) {
  const Icon = item.icon;
  const inner = (
    <>
      {/* Icon-Quadrat */}
      <div
        className="relative w-full aspect-square flex items-center justify-center"
        style={{
          background:   "var(--tg-app-surface)",
          border:       "1px solid var(--tg-app-border)",
          borderRadius: 14,
        }}
      >
        <Icon className="w-6 h-6" strokeWidth={1.6} style={{ color: "var(--tg-admin-accent-text)" }} />

        {/* Badge (Zähler) oben rechts */}
        {item.badge != null && item.badge > 0 && (
          <span
            className="absolute top-1.5 right-1.5 text-sm font-medium flex items-center justify-center"
            style={{
              background: "var(--color-coral)", color: "var(--tg-app-on-accent)", borderRadius: 999,
              minWidth: 18, height: 18, padding: "0 5px", lineHeight: "18px",
            }}
          >
            {item.badge > 99 ? "99+" : item.badge}
          </span>
        )}

        {/* Gesperrt, bis eine native Mini-App-Seite vorhanden ist. */}
        {item.kind === "unavailable" && (
          <LockKeyhole
            className="absolute bottom-1.5 right-1.5 w-3 h-3 opacity-35"
            style={{ color: "var(--tg-app-text)" }}
          />
        )}
      </div>

      {/* Label */}
      <span
        className="text-sm font-medium text-center leading-snug"
        style={{ color: "var(--tg-app-text)" }}
      >
        {item.label}
      </span>
    </>
  );

  const cls = "flex flex-col items-center gap-1.5";
  const style: React.CSSProperties = { touchAction: "manipulation" };

  return item.kind === "native"
    ? <Link href={item.href} className={cls} style={style}>{inner}</Link>
    : <div aria-disabled="true" className={`${cls} opacity-45`} style={style}>{inner}</div>;
}

function MenuListRow({ item }: { item: NavItem }) {
  const Icon = item.icon;
  const inner = (
    <>
      <Icon className="w-5 h-5 shrink-0" strokeWidth={1.6} style={{ color: "var(--tg-admin-accent-text)" }} />
      <span
        className="flex-1 min-w-0 truncate text-[15px] font-medium"
        style={{ color: "var(--tg-app-text)" }}
      >
        {item.label}
      </span>
      {item.badge != null && item.badge > 0 && (
        <span
          className="text-sm font-medium flex items-center justify-center"
          style={{
            background: "var(--color-coral)", color: "var(--tg-app-on-accent)", borderRadius: 999,
            minWidth: 18, height: 18, padding: "0 5px", lineHeight: "18px",
          }}
        >
          {item.badge > 99 ? "99+" : item.badge}
        </span>
      )}
      {item.kind === "unavailable" ? (
        <LockKeyhole className="w-3.5 h-3.5 opacity-40 shrink-0" style={{ color: "var(--tg-app-text)" }} />
      ) : (
        <ChevronRight className="w-4 h-4 opacity-35 shrink-0" style={{ color: "var(--tg-app-text)" }} />
      )}
    </>
  );
  const className = "flex items-center gap-3 p-3";
  const style: React.CSSProperties = {
    background: "var(--tg-app-surface)",
    border: "1px solid var(--tg-app-border)",
    borderRadius: 14,
    touchAction: "manipulation",
  };

  return item.kind === "native"
    ? <Link href={item.href} className={className} style={style}>{inner}</Link>
    : <div aria-disabled="true" className={`${className} opacity-45`} style={style}>{inner}</div>;
}

