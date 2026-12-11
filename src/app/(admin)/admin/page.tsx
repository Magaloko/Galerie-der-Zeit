import Link from "next/link";
import {
  Package,
  Truck,
  TrendingUp,
  Clock,
  ArrowUpRight,
  CreditCard,
  Heart,
  Plus,
  ArrowRight,
} from "lucide-react";
import {
  uebersichtStats,
  letzteProdukte,
  letzteOrders,
} from "@/lib/db/statistiken";
import {
  aktionsItems,
  aktivitaetsFeed,
  umsatzTrend,
  berechneTrend,
} from "@/lib/db/dashboard-v2";
import { ActionBar } from "@/components/admin/dashboard/action-bar";
import { TrendKpi } from "@/components/admin/dashboard/trend-kpi";
import { ActivityFeed } from "@/components/admin/dashboard/activity-feed";
import { OrderWorkspace } from '@/components/admin/dashboard/order-workspace';
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { ZustandBadge } from "@/components/ui/badge";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  const [stats, recente, recentOrders, actions, activity, trends] = await Promise.all([
    uebersichtStats().catch(() => null),
    letzteProdukte(5).catch(() => []),
    letzteOrders(6).catch(() => null),
    aktionsItems().catch(() => null),
    aktivitaetsFeed(24, 12).catch(() => []),
    umsatzTrend().catch(() => null),
  ]);

  // Trend-Berechnungen
  const umsatzHeuteTrend  = trends ? berechneTrend(trends.heute_cents, trends.gestern_cents) : null;
  const umsatzWocheTrend  = trends ? berechneTrend(trends.woche_cents, trends.vorwoche_cents) : null;
  const umsatzMonatTrend  = trends ? berechneTrend(trends.monat_cents, trends.vormonat_cents) : null;

  const formatCents = (cents: number) => formatPreis(cents / 100);

  return (
    <div className="classic-dashboard space-y-5">

      <header className="classic-dashboard-heading">
        <h1>Overview</h1>
        <nav aria-label="Quick actions" className="classic-dashboard-actions">
          <Link href="/admin/produkte/neu" className="classic-primary-action"><Plus size={18} aria-hidden="true" />New Product</Link>
          <Link href="/admin/bestellungen?status=paid"><Truck size={18} aria-hidden="true" />Ready to Ship<ArrowRight size={16} aria-hidden="true" /></Link>
        </nav>
      </header>

      {/* ─── 2. Action-Bar ────────────────────────────────────────── */}
      <ActionBar items={actions} />

      {/* ─── 3. Trend-KPIs (Umsatz mit vs Vortag/Woche/Monat) ────── */}
      {trends && umsatzHeuteTrend && umsatzWocheTrend && umsatzMonatTrend && (
        <div className="classic-revenue-grid">
          <TrendKpi
            label="Revenue Today"
            value={formatCents(trends.heute_cents)}
            trend={umsatzHeuteTrend}
            vergleich="Yesterday"
            formatVergleich={formatCents}
            icon={CreditCard}
          />
          <TrendKpi
            label="Last 7 Days"
            value={formatCents(trends.woche_cents)}
            trend={umsatzWocheTrend}
            vergleich="Previous 7 days"
            formatVergleich={formatCents}
            icon={TrendingUp}
            href="/admin/statistiken"
          />
          <TrendKpi
            label="Last 30 Days"
            value={formatCents(trends.monat_cents)}
            trend={umsatzMonatTrend}
            vergleich="Previous 30 days"
            formatVergleich={formatCents}
            icon={TrendingUp}
            href="/admin/statistiken"
          />
        </div>
      )}

      {/* ─── 4. Secondary KPIs (4 Mini-Cards) ────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniKpi
          label="Open Orders"
          value={stats?.bestellungen_pending ?? "—"}
          icon={Clock}
          href="/admin/bestellungen?status=pending"
          tone={(stats?.bestellungen_pending ?? 0) > 0 ? "warn" : "default"}
        />
        <MiniKpi
          label="Shipped Today"
          value={stats?.bestellungen_heute_versandt ?? "—"}
          icon={Truck}
          tone={(stats?.bestellungen_heute_versandt ?? 0) > 0 ? "good" : "default"}
        />
        <MiniKpi
          label="Catalog Items"
          value={stats?.produkte_verfuegbar ?? "–"}
          icon={Package}
          href="/admin/produkte"
        />
        <MiniKpi
          label="In Wishlists"
          value={stats?.wunschliste_user ?? "—"}
          icon={Heart}
        />
      </div>

      {/* ─── 5. Bestellungen + ActivityFeed ──────────────────────── */}
      <div className="dashboard-workspace">
        <OrderWorkspace orders={recentOrders}/>
        <ActivityFeed eintraege={activity} />
      </div>

      {/* Recently added products */}
      <div>

        <section
          className="classic-dashboard-section"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-lg text-vintage-espresso flex items-center gap-2">
              <Package className="w-4 h-4 text-vintage-gold" /> Recently Added
            </h2>
            <Link
              href="/admin/produkte"
              className="classic-section-link"
            >
              All Products <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {recente.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Package className="w-8 h-8 text-vintage-sand mb-2" />
              <p className="text-sm font-sans text-vintage-dust">No products yet</p>
            </div>
          ) : (
            <div className="divide-y divide-vintage-sand/50">
              {recente.map(p => (
                <Link
                  key={p.id}
                  href={`/admin/produkte/${p.id}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-vintage-parchment/40 -mx-2 px-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-vintage-ink font-sans truncate">{p.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <ZustandBadge zustand={p.zustand} />
                      <span className="text-xs text-vintage-dust">
                        {new Date(p.erstellt_am).toLocaleDateString("en-US")}
                      </span>
                    </div>
                  </div>
                  <p className="font-serif text-vintage-espresso text-sm flex-shrink-0">
                    {formatPreis(p.preis, normalizeCurrency(p.waehrung))}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

      </div>

      {/* Inventory summary */}
      <section
        className="classic-dashboard-summary grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        <div>
          <p className="classic-summary-label">
            Inventory Value
          </p>
          <p className="classic-summary-value">
            {stats ? formatPreis(stats.gesamtwert) : "—"}
          </p>
          {stats && (
            <p className="classic-summary-label mt-2">
              Avg. {formatPreis(stats.durchschnittspreis)} per item
            </p>
          )}
        </div>

        <div>
          <p className="classic-summary-label">
            Total Revenue
          </p>
          <p className="classic-summary-value">
            {stats ? formatPreis((stats.umsatz_gesamt_cents ?? 0) / 100) : "—"}
          </p>
          {stats && (
            <p className="classic-summary-label mt-2">
              {stats.produkte_verkauft} items sold
            </p>
          )}
        </div>

        <div>
          <p className="classic-summary-label">
            Catalog
          </p>
          <div className="space-y-1.5 mt-3">
            <Row label="Active Products" value={stats?.produkte_verfuegbar} />
            <Row label="Categories"      value={stats?.kategorien} />
            <Row label="In Wishlists"    value={stats?.wunschliste_user} />
          </div>
        </div>
      </section>
    </div>
  );
}

function normalizeCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "USD";
}

/* ── Sub-Components ───────────────────────────────────────────────────── */

function MiniKpi({
  label, value, icon: Icon, href, tone = "default",
}: {
  label: string;
  value: string | number;
  icon:  React.ElementType;
  href?: string;
  tone?: "default" | "warn" | "good";
}) {
  const borderColor = {
    default: "var(--color-line)",
    warn:    "var(--color-coral)",
    good:    "#7A8B6F",
  }[tone];

  const inner = (
    <div
      className="classic-mini-kpi"
      style={{ borderColor }}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className="text-xs font-medium flex items-center gap-1.5"
          style={{ color: "var(--color-ink-soft)" }}
        >
          <Icon className="w-3 h-3" style={{ color: "var(--color-coral)" }} />
          {label}
        </p>
        {href && (
          <ArrowUpRight
            className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity shrink-0"
            style={{ color: "var(--color-coral)" }}
          />
        )}
      </div>
      <p
        className="mt-2"
        style={{
          fontFamily: "var(--font-sans)",
          fontWeight: 600,
          fontSize:   22,
          color:      "var(--color-ink)",
          lineHeight: 1,
        }}
      >
        {value}
      </p>
    </div>
  );

  return href ? <Link href={href}>{inner}</Link> : inner;
}

function Row({ label, value }: { label: string; value: string | number | undefined | null }) {
  return (
    <div className="flex items-center justify-between text-xs font-sans">
      <span className="classic-summary-label">{label}</span>
      <span className="font-semibold">{value ?? "–"}</span>
    </div>
  );
}
