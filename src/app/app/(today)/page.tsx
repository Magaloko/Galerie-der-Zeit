import Link from "next/link";
import { query } from "@/lib/db";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";
import { Plus, LayoutGrid, ArrowRight } from "lucide-react";
import { PushToggle } from "./push-toggle";
import { TodayFeed } from "@/components/dashboard/today-feed";

export const dynamic = "force-dynamic";

async function loadToday() {
  const r = await query<{ revenue_today_cents: number; orders_pending: number }>(
    `SELECT
       (SELECT COALESCE(SUM(total_cents),0)::int FROM sebo.orders
         WHERE bezahlt_am::date = CURRENT_DATE AND status NOT IN ('cancelled','refunded')) AS revenue_today_cents,
       (SELECT COUNT(*)::int FROM sebo.orders
         WHERE status IN ('pending','paid') AND versendet_am IS NULL) AS orders_pending`,
  );
  return r.rows[0] ?? { revenue_today_cents: 0, orders_pending: 0 };
}

/* /app — „Сегодня": Tagesüberblick für den Betreiber. */
export default async function AppHeutePage() {
  const [today, b] = await Promise.all([
    loadToday().catch(() => ({ revenue_today_cents: 0, orders_pending: 0 })),
    adminBadgeCounts().catch(() => null),
  ]);
  const heute = new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="px-4 py-4 space-y-5">
      <p className="text-[10px] uppercase font-medium" style={{ letterSpacing: "0.24em", color: "var(--color-coral)" }}>
        ✦ {heute}
      </p>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Kpi label="Revenue Today" value={today.revenue_today_cents > 0 ? `$${Math.round(today.revenue_today_cents / 100).toLocaleString("en-US")}` : "—"} />
        <Kpi label="Open Orders"   value={String(today.orders_pending)} accent={today.orders_pending > 0} href="/app/bestellungen" />
        <Kpi label="New Leads"     value={String(b?.leads_unread ?? 0)}   accent={(b?.leads_unread ?? 0) > 0} href="/app/leads" />
        <Kpi label="Tasks Today"   value={String(b?.crm_tasks_today ?? 0)} href="/app/crm/tasks" />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <Action href="/app/produkte/neu"   icon={Plus}       label="New Product" primary />
        <Action href="/app/menu"           icon={LayoutGrid} label="All Sections" />
      </div>

      {/* Web-Push für Operator-Alerts (neuer Lead / neue Bestellung) */}
      <PushToggle />

      {/* Geteilte „Сегодня"-Sektion: Что сделать + Активность */}
      <TodayFeed />
    </div>
  );
}

function Kpi({ label, value, accent, href }: { label: string; value: string; accent?: boolean; href?: string }) {
  const inner = (
    <div className={`app-card p-3${accent ? " app-card-accent" : ""}`}>
      <p className="text-[10px] uppercase font-medium mb-1" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>{label}</p>
      <p style={{ fontFamily: "var(--font-display)", fontSize: 22, color: "var(--color-ink)", lineHeight: 1 }}>{value}</p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function Action({ href, icon: Icon, label, primary }: { href: string; icon: React.ElementType; label: string; primary?: boolean }) {
  return (
    <Link href={href} className={`app-action${primary ? " app-action-primary" : ""}`}>
      <Icon className="w-4 h-4" />
      <span className="text-[12px] uppercase font-medium" style={{ letterSpacing: "0.12em" }}>{label}</span>
      {!primary && <ArrowRight className="w-3.5 h-3.5 opacity-40" />}
    </Link>
  );
}
