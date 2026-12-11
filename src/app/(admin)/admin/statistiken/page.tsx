import Link from "next/link";
import { VisitorAnalytics } from "@/components/admin/visitor-analytics";
import { visitorDays } from "@/lib/db/visitor-analytics";
import { requireModul } from "@/lib/db/operator-modules";
import { getModuleBase } from "@/lib/module-base-server";
import { PreisanalyseContent } from "@/app/(admin)/admin/preisanalyse/page";
import {
  uebersichtStats,
  betriebsStats,
  produktTimeline,
  kategorieVerteilung,
  zustandVerteilung,
} from "@/lib/db/statistiken";
import { productMetricsDashboard } from "@/lib/db/product-metrics";
import { StatistikCharts } from "./charts-client";
import { formatPreis } from "@/lib/utils/preis";
import {
  Package,
  ShoppingBag,
  Mail,
  Heart,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Статистика" };
export const dynamic = "force-dynamic";

function MiniStat({
  label, wert, icon: Icon,
}: { label: string; wert: string | number; icon: React.ElementType }) {
  return (
    <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-3.5 h-3.5 text-vintage-gold" />
        <p className="text-xs font-sans uppercase tracking-widest text-vintage-dust">{label}</p>
      </div>
      <p className="font-serif text-2xl text-vintage-espresso">{wert}</p>
    </div>
  );
}

export default async function StatistikenPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[]; tab?: string | string[] }>;
}) {
  await requireModul("statistiken");
  const base = await getModuleBase();
  const sp = await searchParams;
  const tabRaw = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const activeTab = tabRaw === "preise" ? "preise" : "overview";

  if (activeTab === "preise") {
    return (
      <div className="space-y-6 max-w-7xl">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-vintage-gold text-xs tracking-widest">✦</p>
            <h1 className="font-serif text-3xl text-vintage-espresso">Статистика и анализ цен</h1>
            <p className="text-vintage-dust text-sm font-sans mt-1">
              Трафик, спрос, распределение цен и закупка
            </p>
          </div>
          <nav aria-label="Разделы статистики" className="filter-bar">
            <Link href={`${base}/statistiken`} className="filter-tab">Обзор и трафик</Link>
            <Link href={`${base}/statistiken?tab=preise`} className="filter-tab filter-tab-active" aria-current="page">Анализ цен</Link>
          </nav>
        </div>
        <PreisanalyseContent variant="web" />
      </div>
    );
  }

  const days = visitorDays(sp.days);
  // allSettled: einzelne Query-Fehler reißen die ganze Seite nicht ab
  const results = await Promise.allSettled([
    uebersichtStats(),
    betriebsStats(),
    produktTimeline(30),
    kategorieVerteilung(),
    zustandVerteilung(),
    productMetricsDashboard(8),
  ]);

  const stats      = results[0].status === "fulfilled" ? results[0].value : null;
  const betrieb    = results[1].status === "fulfilled" ? results[1].value : null;
  const timeline   = results[2].status === "fulfilled" ? results[2].value : [];
  const kategorien = results[3].status === "fulfilled" ? results[3].value : [];
  const zustand    = results[4].status === "fulfilled" ? results[4].value : [];
  const metrics    = results[5].status === "fulfilled" ? results[5].value : null;

  return (
    <div className="space-y-8 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-vintage-gold text-xs tracking-widest">✦</p>
          <h1 className="font-serif text-3xl text-vintage-espresso">Статистика и анализ цен</h1>
          <p className="text-vintage-dust text-sm font-sans mt-1">
            Обзор инвентаря, трафика и эффективности
          </p>
        </div>
        <nav aria-label="Разделы статистики" className="filter-bar">
          <Link href={`${base}/statistiken`} className="filter-tab filter-tab-active" aria-current="page">Обзор и трафик</Link>
          <Link href={`${base}/statistiken?tab=preise`} className="filter-tab">Анализ цен</Link>
        </nav>
      </div>

      <VisitorAnalytics days={days} />

      {betrieb && (
        <section className="space-y-4">
          <div>
            <p className="text-vintage-gold text-xs tracking-widest uppercase">Операционная готовность</p>
            <h2 className="font-serif text-2xl text-vintage-espresso">Что мешает продажам</h2>
            <p className="text-vintage-dust text-sm font-sans mt-1">Еженедельный фокус: опубликовать, улучшить, проверить цену.</p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
            <MiniStat label="Черновики" wert={betrieb.entwuerfe_gesamt} icon={Package} />
            <MiniStat label="Готовы к проверке" wert={betrieb.sofort_pruefbar} icon={Sparkles} />
            <MiniStat label="Без фото" wert={betrieb.ohne_hauptbild} icon={Package} />
            <MiniStat label="Слабый текст" wert={betrieb.ohne_beschreibung} icon={Mail} />
            <MiniStat label="Без маржи" wert={betrieb.ohne_profitdaten} icon={ShoppingBag} />
            <MiniStat label="Активно в продаже" wert={betrieb.aktive_verkaufbar} icon={Heart} />
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
              <p className="text-xs font-sans uppercase tracking-widest text-vintage-dust mb-2">Нужно сделать на этой неделе</p>
              <p className="font-serif text-2xl text-vintage-espresso">5 / 5 / 3</p>
              <p className="text-sm text-vintage-dust font-sans mt-2">5 товаров опубликовать, 5 улучшить, 3 цены проверить.</p>
            </div>
            <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
              <p className="text-xs font-sans uppercase tracking-widest text-vintage-dust mb-2">Спрос 30 дней</p>
              <p className="font-serif text-2xl text-vintage-espresso">{betrieb.nachfrage_30tage}</p>
              <p className="text-sm text-vintage-dust font-sans mt-2">Views, контакты, избранное и добавления в корзину из CRM-событий.</p>
            </div>
            <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
              <p className="text-xs font-sans uppercase tracking-widest text-vintage-dust mb-2">Checkout</p>
              <p className="font-serif text-2xl text-vintage-espresso">{betrieb.checkout_starts_30tage} / {betrieb.checkout_failures_30tage}</p>
              <p className="text-sm text-vintage-dust font-sans mt-2">Стартов / ошибок за 30 дней. Ошибки не блокируют аналитику.</p>
            </div>
          </div>
        </section>
      )}

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <MiniStat label="Всего"        wert={stats.produkte_gesamt}     icon={Package}     />
          <MiniStat label="Активны"      wert={stats.produkte_verfuegbar} icon={ShoppingBag} />
          <MiniStat label="Продано"      wert={stats.produkte_verkauft}   icon={ShoppingBag} />
          <MiniStat label="Избранные"    wert={stats.produkte_featured}   icon={Sparkles}    />
          <MiniStat label="Контакты"     wert={stats.kontakt_gesamt}      icon={Mail}        />
          <MiniStat label="Избранное"    wert={stats.wunschliste_user}    icon={Heart}       />
          <MiniStat label="Закупка открыта" wert={stats.produkte_sourcing_offen} icon={Sparkles} />
          <MiniStat label="Источники"    wert={stats.produkte_mit_quelle} icon={Package} />
          <MiniStat label="Ø Маржа"      wert={`${Math.round(stats.sourcing_marge_avg)}%`} icon={ShoppingBag} />
        </div>
      )}

      {stats && (
        <div
          className="bg-vintage-espresso text-vintage-cream p-8 grid md:grid-cols-3 gap-6"
          style={{ borderRadius: "var(--radius-card)" }}
        >
          <div>
            <p className="text-vintage-gold text-xs tracking-widest uppercase mb-2">Стоимость инвентаря</p>
            <p className="font-serif text-3xl">{formatPreis(stats.gesamtwert)}</p>
            <p className="text-vintage-cream/60 text-xs mt-1 font-sans">Всех доступных товаров</p>
          </div>
          <div>
            <p className="text-vintage-gold text-xs tracking-widest uppercase mb-2">Средняя цена</p>
            <p className="font-serif text-3xl">{formatPreis(stats.durchschnittspreis)}</p>
            <p className="text-vintage-cream/60 text-xs mt-1 font-sans">За единицу</p>
          </div>
          <div>
            <p className="text-vintage-gold text-xs tracking-widest uppercase mb-2">Категории</p>
            <p className="font-serif text-3xl">{stats.kategorien}</p>
            <p className="text-vintage-cream/60 text-xs mt-1 font-sans">Активные в системе</p>
          </div>
        </div>
      )}

      {metrics && (
        <section className="space-y-4">
          <div>
            <p className="text-vintage-gold text-xs tracking-widest uppercase">BorzSport Metrics</p>
            <h2 className="font-serif text-2xl text-vintage-espresso">Просмотры и запросы товаров</h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <MiniStat label="Views total" wert={metrics.summary.total_views} icon={Package} />
            <MiniStat label="Views 7d" wert={metrics.summary.views_7d} icon={ShoppingBag} />
            <MiniStat label="Views 30d" wert={metrics.summary.views_30d} icon={Sparkles} />
            <MiniStat label="Tracked" wert={metrics.summary.tracked_products} icon={Heart} />
            <MiniStat label="Open inquiries" wert={metrics.summary.open_inquiries} icon={Mail} />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
              <h3 className="font-serif text-xl text-vintage-espresso mb-4">Top products by views</h3>
              {metrics.top_products.length === 0 ? (
                <p className="text-sm text-vintage-dust font-sans">Noch keine Produktaufrufe getrackt.</p>
              ) : (
                <div className="space-y-3">
                  {metrics.top_products.map(p => (
                    <div key={p.produkt_id} className="flex items-start justify-between gap-3 border-b border-vintage-sand/60 pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="font-sans text-sm text-vintage-espresso truncate">{p.name}</p>
                        <p className="text-xs text-vintage-dust font-mono truncate">{p.slug}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-serif text-lg text-vintage-espresso">{p.views_30d}</p>
                        <p className="text-[10px] text-vintage-dust uppercase tracking-widest">30d · {p.views_total} total</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
              <h3 className="font-serif text-xl text-vintage-espresso mb-4">Open product inquiries</h3>
              {metrics.recent_inquiries.length === 0 ? (
                <p className="text-sm text-vintage-dust font-sans">Keine offenen Produktanfragen.</p>
              ) : (
                <div className="space-y-3">
                  {metrics.recent_inquiries.map(i => (
                    <div key={i.id} className="border-b border-vintage-sand/60 pb-3 last:border-0 last:pb-0">
                      <p className="font-sans text-sm text-vintage-espresso truncate">{i.produkt_name ?? "Produkt"}</p>
                      <p className="text-xs text-vintage-dust truncate">{i.kontakt_name ?? i.kontakt_email ?? i.quelle} · {i.status}</p>
                      {i.vorschau && <p className="text-xs text-vintage-dust mt-1 line-clamp-2">{i.vorschau}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <StatistikCharts
        timeline={timeline}
        kategorien={kategorien}
        zustand={zustand}
      />
    </div>
  );
}
