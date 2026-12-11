import Link from "next/link";
import { loadVisitorAnalytics, type VisitorDays } from "@/lib/db/visitor-analytics";

const actionLabels: Record<string, string> = {
  page_viewed: "Просмотр страницы", bot_started: "Запуск бота", product_viewed: "Просмотр товара",
  product_contact_clicked: "Нажатие контакта", product_favorited: "В избранное", cart_item_added: "В корзину",
  checkout_started: "Начало заказа", checkout_completed: "Заказ завершён", checkout_failed: "Ошибка заказа", login: "Вход",
};

/** Server-only: its callers must require the web statistics module / Telegram admin role. */
export async function VisitorAnalytics({ days = 30, telegram = false }: { days?: VisitorDays; telegram?: boolean }) {
  const report = await loadVisitorAnalytics(days).catch(() => null);
  const panel = telegram ? "border border-[var(--tg-app-border)] bg-[var(--tg-app-surface)] text-[var(--tg-app-text)]" : "border border-vintage-sand bg-vintage-white text-vintage-espresso";
  const muted = telegram ? "text-[var(--tg-app-label)]" : "text-vintage-dust";
  const base = telegram ? "/tg/admin/statistik" : "/admin/statistiken";
  return <section className={`space-y-4 p-4 my-5 ${panel}`} aria-label="Посещения">
    <h2 className="font-serif text-2xl" style={{ color: "inherit" }}>Посещения и действия</h2>
    <nav className="flex flex-wrap gap-2" aria-label="Период посещений">
      {([7, 30, 90] as const).map(n => <Link key={n} href={`${base}?days=${n}`} aria-current={days === n ? "page" : undefined} className={`px-3 py-2 border ${days === n ? "font-bold underline" : ""}`}>{n} дней</Link>)}
    </nav>
    <p className={`text-sm ${muted}`}>Дни по Алматы. Просмотры сайта и Mini App учитываются после согласия на аналитику. Сбор начинается после публикации; прошлые посещения и просмотры канала недоступны. Контакты видны только когда известны.</p>
    {!report ? <p role="status">Статистика посещений временно недоступна.</p> : <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {([["Просмотры", report.totals.views], ["Посетители", report.totals.visitors], ["Сессии", report.totals.sessions], ["Запуски бота", report.totals.bot_starts]] as const).map(([label, value]) => <div key={label}><p className={`text-sm ${muted}`}>{label}</p><p className="text-2xl tabular-nums">{value}</p></div>)}
      </div>
      <p className={`text-sm ${muted}`}>Посетители: известный клиент, проверенный Telegram-пользователь или анонимный браузер. Анонимные устройства считаются отдельно. Запуски бота — отдельные события, не просмотры страниц.</p>
      <div className="space-y-1">
        {report.channels.map(c => <p key={c.channel} className="text-sm">{c.channel === "telegram" ? "Mini App" : "Сайт"}: {c.views} просмотров · {c.visitors} посетителей · {c.sessions} сессий</p>)}
      </div>
      <details><summary className="cursor-pointer py-2">По дням · {days} дней</summary><div className="overflow-x-auto"><table className="w-full text-sm tabular-nums"><thead><tr>{["Дата", "Просмотры", "Посетители", "Сессии", "Бот"].map(h => <th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{report.daily.map(d => <tr key={d.day}><td className="p-2 whitespace-nowrap">{d.day}</td>{[d.views, d.visitors, d.sessions, d.bot_starts].map((v,i) => <td key={i} className="p-2">{v}</td>)}</tr>)}</tbody></table></div></details>
      <div className="grid md:grid-cols-2 gap-4">
        <div><h3 className="font-medium mb-2" style={{ color: "inherit" }}>Популярные страницы</h3>{report.pages.length ? report.pages.map(p => <p key={p.path} className="flex justify-between gap-3 text-sm py-1"><span className="break-all">{p.path}</span><span>{p.views}</span></p>) : <p className={`text-sm ${muted}`}>Пока нет просмотров.</p>}</div>
        <div><h3 className="font-medium mb-2" style={{ color: "inherit" }}>Источники</h3>{report.sources.length ? report.sources.map(s => <p key={s.source} className="flex justify-between gap-3 text-sm py-1"><span className="break-all">{s.source === "direct" ? "Прямой переход" : s.source}</span><span>{s.views}</span></p>) : <p className={`text-sm ${muted}`}>Пока нет источников.</p>}</div>
      </div>
      <div><h3 className="font-medium mb-2" style={{ color: "inherit" }}>Последние действия · до 40</h3>{report.recent.length ? <ul className="space-y-3">{report.recent.map(r => <li key={r.id} className="text-sm border-b pb-2 last:border-0 break-words">
        <p>{r.name || (r.username ? `@${r.username.replace(/^@/, "")}` : "Анонимный посетитель")}{r.phone ? ` · ${r.phone}` : ""}{r.name && r.username ? ` · @${r.username.replace(/^@/, "")}` : ""}</p>
        <p className={muted}>{actionLabels[r.action] ?? "Действие клиента"}{r.path ? ` · ${r.path}` : ""} · {r.channel === "telegram" ? "Telegram" : "Сайт"}</p>
        <time className={muted} dateTime={r.at}>{new Date(r.at).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", dateStyle: "short", timeStyle: "short" })}</time>
      </li>)}</ul> : <p className={`text-sm ${muted}`}>Пока нет действий.</p>}</div>
    </>}
  </section>;
}
