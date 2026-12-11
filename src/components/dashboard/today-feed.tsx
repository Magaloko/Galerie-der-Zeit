import Link from "next/link";
import {
  ShoppingBag, CreditCard, Truck, UserPlus, Mail, Package, Activity, ChevronRight, CheckCircle2, MessageCircle, ClipboardCheck,
} from "lucide-react";
import { aktionsItems, aktivitaetsFeed } from "@/lib/db/dashboard-v2";
import type { AktionsItem, AktivitaetsEintrag, AktivitaetsTyp } from "@/lib/db/dashboard-v2";
import { formatPreis } from "@/lib/utils/preis";

/* ──────────────────────────────────────────────────────────────────────────
 * TodayFeed — geteilte „Сегодня"-Dashboard-Sektion
 *
 * Server-Komponente: lädt selbst aktionsItems() + aktivitaetsFeed(24, 8).
 * Wird identisch in der Web-Operator-App (/app) und in der Telegram-
 * Mini-App-Admin (/tg/admin) eingesetzt.
 *
 * Styling: theme-adaptiv (Telegram-WebApp-Theme-Vars) mit Brand-Fallback.
 *   Keine Web-only-Deps (kein gsap/lenis), mobil-first, eckig.
 * ────────────────────────────────────────────────────────────────────────── */

const TG_SECTION = "var(--feed-surface, var(--tg-theme-section-bg-color, #fff))";
const TG_TEXT    = "var(--feed-text, var(--tg-theme-text-color, var(--color-ink)))";
const TG_HINT    = "var(--feed-label, var(--tg-theme-hint-color, var(--color-ink-mute)))";
const CORAL      = "var(--feed-accent, var(--color-coral))";

const URGENCY_DOT: Record<"info" | "warn" | "critical", string> = {
  critical: "var(--color-coral-deep)",
  warn:     "var(--color-coral)",
  info:     "var(--color-ink-mute)",
};

const TYP_ICON: Record<AktivitaetsTyp, React.ElementType> = {
  order_created:       ShoppingBag,
  order_paid:          CreditCard,
  order_shipped:       Truck,
  customer_registered: UserPlus,
  kontakt_received:    Mail,
  lead_received:       Mail,
  product_added:       Package,
};

const TYP_COLOR: Record<AktivitaetsTyp, string> = {
  order_created:       "var(--color-coral)",
  order_paid:          "#7F8C5A",
  order_shipped:       "#52663F",
  customer_registered: "var(--color-cobalt, #1A2342)",
  kontakt_received:    "#C9A84C",
  lead_received:       "#C9A84C",
  product_added:       "var(--color-ink-mute)",
};

/** Relative time in English: "just now" / "5m ago" / "2h ago". */
function relativeZeit(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const minute = 60_000;
  const stunde = 60 * minute;

  if (diffMs < minute)      return "just now";
  if (diffMs < 60 * minute) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < 24 * stunde) return `${Math.floor(diffMs / stunde)}h ago`;
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export async function TodayFeed({
  aktivitaetStunden = 24,
  navigationContext = "web",
}: {
  aktivitaetStunden?: number;
  navigationContext?: "web" | "telegram";
} = {}) {
  const [actions, activity] = await Promise.all([
    aktionsItems().catch(() => []),
    aktivitaetsFeed(aktivitaetStunden, 8).catch(() => []),
  ]);

  const telegram = navigationContext === "telegram";
  if (telegram) return <TelegramToday actions={actions} activity={activity} />;
  const eyebrow: React.CSSProperties = {
    letterSpacing: telegram ? "normal" : "0.24em",
    color: telegram ? TG_TEXT : TG_HINT,
  };

  return (
    <div className={telegram ? "tg-admin-feed space-y-3" : "space-y-3"}>
      {/* ─── Что сделать сегодня ──────────────────────────────────── */}
      <section
        className="tg-feed-card p-4"
        style={{ background: TG_SECTION, border: "1px solid var(--feed-border, var(--color-line))", borderRadius: 16 }}
      >
        <h2 className={telegram ? "text-base font-semibold mb-3" : "text-[10px] uppercase font-medium mb-3"} style={eyebrow}>
          To Do Today
        </h2>

        {actions.length === 0 ? (
          <p className="text-[13px]" style={{ color: TG_HINT }}>
            All caught up ✓
          </p>
        ) : (
          <ul className="space-y-0.5">
            {actions.map(item => (
              <li key={item.schluessel}>
                <Link
                  href={dashboardHref(item.href, navigationContext)}
                  className="tg-feed-action flex items-center gap-2.5 py-2 -mx-2 px-2"
                  style={{ borderRadius: 4, touchAction: "manipulation" }}
                >
                  <span
                    className="shrink-0"
                    style={{
                      width: 8, height: 8, borderRadius: 999,
                      background: telegram ? item.urgency === "info" ? TG_HINT : CORAL : URGENCY_DOT[item.urgency],
                    }}
                  />
                  <span className="tg-feed-title flex-1 text-[13px] leading-snug" style={{ color: TG_TEXT }}>
                    {item.label}
                  </span>
                  <span
                    className="tg-feed-count shrink-0 text-[11px] font-medium tabular-nums"
                    style={{ color: CORAL }}
                  >
                    {item.count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ─── Активность ───────────────────────────────────────────── */}
      <section
        className="tg-feed-card p-4"
        style={{ background: TG_SECTION, border: "1px solid var(--feed-border, var(--color-line))", borderRadius: 16 }}
      >
        <h2 className={telegram ? "flex items-center gap-2 text-base font-semibold mb-3" : "flex items-center gap-1.5 text-[10px] uppercase font-medium mb-3"} style={eyebrow}>
          <Activity className="w-3 h-3" style={{ color: CORAL }} />
          Activity
        </h2>

        {activity.length === 0 ? (
          <p className="text-[13px]" style={{ color: TG_HINT }}>
            Quiet so far
          </p>
        ) : (
          <ol className="space-y-2.5">
            {activity.map((e, i) => (
              <FeedItem key={i} eintrag={e} navigationContext={navigationContext} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const TELEGRAM_ACTIONS: Record<string, { title: string; hint: string; icon: React.ElementType }> = {
  "orders-ship": { title: "Ship orders", hint: "Paid and awaiting dispatch", icon: Truck },
  "orders-pending": { title: "Check payments", hint: "Orders awaiting payment", icon: CreditCard },
  kontakt: { title: "Reply to messages", hint: "Inquiries from the website", icon: Mail },
  leads: { title: "Reply to leads", hint: "Open inbox", icon: MessageCircle },
  tasks: { title: "Open tasks", hint: "Review next steps", icon: ClipboardCheck },
};

function TelegramToday({ actions, activity }: { actions: AktionsItem[]; activity: AktivitaetsEintrag[] }) {
  const actionable = actions.filter(item => !item.schluessel.startsWith("stock-") && item.schluessel !== "b2b");
  return <div className="tg-admin-feed tg-today-friendly space-y-2.5">
    {actionable.length ? (
      <section className="tg-feed-card tg-admin-card">
        <h2 className="tg-today-heading">To Do Today</h2>
        <p className="tg-admin-meta mb-3">Choose an action to jump straight to the relevant section.</p>
        <ul className="tg-action-list">
          {actionable.map(item => {
            const action = TELEGRAM_ACTIONS[item.schluessel] ?? { title: item.label, hint: "Open section", icon: ShoppingBag };
            const Icon = action.icon;
            return <li key={item.schluessel}><Link href={dashboardHref(item.href, "telegram")} className="tg-next-action" aria-label={`${action.title}: ${item.count}. ${action.hint}`}>
              <span className="tg-action-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1"><span className="tg-feed-title block font-semibold">{action.title}</span><span className="tg-feed-meta block">{action.hint}</span></span>
              <span className="tg-feed-count">{item.count}</span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link></li>;
          })}
        </ul>
      </section>
    ) : (
      <div className="tg-feed-card tg-today-clear-bar" role="status">
        <span className="tg-today-clear-bar-lead">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>No pending actions</span>
        </span>
      </div>
    )}
    {activity.length ? (
      <section className="tg-feed-card tg-admin-card">
        <h2 className="tg-today-heading"><Activity className="h-5 w-5" aria-hidden="true" />Activity</h2>
        <ol className="tg-activity-list">{activity.map((entry, index) => <FeedItem key={index} eintrag={entry} navigationContext="telegram" />)}</ol>
      </section>
    ) : (
      <section className="tg-feed-card tg-today-empty-activity">
        <h2 className="tg-today-inline-heading"><Activity className="h-4 w-4 shrink-0" aria-hidden="true" />Activity</h2>
        <span className="tg-admin-meta text-xs">Quiet so far</span>
      </section>
    )}
  </div>;
}

function FeedItem({
  eintrag,
  navigationContext,
}: {
  eintrag: AktivitaetsEintrag;
  navigationContext: "web" | "telegram";
}) {
  const Icon  = TYP_ICON[eintrag.typ] ?? Activity;
  const color = navigationContext === "telegram" ? CORAL : TYP_COLOR[eintrag.typ] ?? CORAL;
  const telegramProduct = navigationContext === "telegram" && eintrag.typ === "product_added";
  const title = telegramProduct ? eintrag.titel.replace(/^(Товар добавлен|Product added):\s*/, "") : eintrag.titel;

  const inner = (
    <div className="flex items-start gap-2.5">
      <span
        className="shrink-0 flex items-center justify-center mt-0.5"
        style={{
          width: 26, height: 26, borderRadius: 999,
          background: "rgba(15, 20, 48, 0.04)",
          border: "1px solid var(--feed-border, var(--color-line))",
        }}
      >
        <Icon className="w-3 h-3" style={{ color }} />
      </span>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`tg-feed-title text-[13px] leading-snug ${navigationContext === "telegram" ? "break-words" : "truncate"}`} style={{ color: TG_TEXT, fontWeight: 500 }}>
            {title}
          </p>
          {!telegramProduct && eintrag.cents != null && eintrag.cents > 0 && (
            <span className="tg-feed-meta shrink-0 text-[11px] tabular-nums" style={{ color: TG_HINT }}>
              {formatPreis(eintrag.cents / 100)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          {telegramProduct && <span className="tg-feed-meta">Product added ·</span>}
          <span className="tg-feed-meta text-[10px]" style={{ color: TG_HINT }}>
            {relativeZeit(eintrag.zeitstempel)}
          </span>
          {!telegramProduct && eintrag.detail && (
            <>
              <span className="text-[10px] opacity-40" style={{ color: TG_HINT }}>·</span>
              <span className="tg-feed-meta text-[11px] truncate" style={{ color: TG_HINT }}>
                {eintrag.detail}
              </span>
            </>
          )}
        </div>
        {telegramProduct && eintrag.href && <span className="tg-activity-cta">Open item <ChevronRight className="h-4 w-4" aria-hidden="true" /></span>}
      </div>
    </div>
  );

  return <li>{eintrag.href ? (
    <Link
      href={dashboardHref(eintrag.href, navigationContext)}
      className="block -mx-2 px-2 py-1"
      style={{ borderRadius: 6, touchAction: "manipulation" }}
    >
      {inner}
    </Link>
  ) : (
    inner
  )}</li>;
}

function dashboardHref(href: string, navigationContext: "web" | "telegram"): string {
  if (navigationContext !== "telegram") return href;

  if (href.startsWith("/admin/crm/tasks") || href.startsWith("/app/crm/tasks")) return "/tg/admin/tasks";

  if (href.startsWith("/admin/bestellungen/")) return "/tg/admin/orders";
  if (href.startsWith("/admin/bestellungen")) return href.replace("/admin/bestellungen", "/tg/admin/orders");
  if (href.startsWith("/admin/b2b")) return href.replace("/admin/b2b", "/tg/admin/b2b");
  if (href.startsWith("/admin/kontakt") || href.startsWith("/admin/leads")) return "/tg/admin/inbox";
  if (href.startsWith("/admin/produkte")) return href.replace("/admin/produkte", "/tg/admin/produkte");
  if (href.startsWith("/admin/kunden")) return href.replace("/admin/kunden", "/tg/admin/kunden");
  if (href.startsWith("/admin")) return "/tg/admin";
  return href;
}
