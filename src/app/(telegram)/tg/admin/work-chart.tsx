import Link from "next/link";
import { BarChart3, ShoppingBag, ListTodo, Mail, MessageCircle } from "lucide-react";
import type { AdminBadgeCounts } from "@/lib/db/dashboard-v2";

/** Independent counts on one scale: these categories are not slices of a total. */
export function AdminWorkChart({ counts }: { counts: AdminBadgeCounts | null }) {
  const rows = counts ? [
    { label: "Заказы в работе", value: counts.orders_pending, href: "/tg/admin/orders", icon: ShoppingBag, tone: "coral" },
    { label: "Задачи к выполнению", value: counts.crm_tasks_today, href: "/tg/admin/tasks", icon: ListTodo, tone: "blue" },
    { label: "Новые обращения", value: counts.leads_unread, href: "/tg/admin/inbox", icon: MessageCircle, tone: "green" },
    { label: "Сообщения с сайта", value: counts.kontakt_neu, href: "/tg/admin/inbox", icon: Mail, tone: "purple" },
  ] : [];
  const max = Math.max(1, ...rows.map(row => row.value));
  return (
    <figure className="tg-work-chart" aria-label="Открытые дела">
      <figcaption className="flex items-center gap-2 text-base font-semibold">
        <BarChart3 className="h-5 w-5" aria-hidden="true" /> Открытые дела
      </figcaption>
      {counts === null ? <p className="tg-admin-meta mt-3">Данные временно недоступны. Обновите страницу.</p> : <>
        <div className="tg-work-axis" aria-hidden="true"><span>Количество · 0</span><span>{max}</span></div>
        <ul className="tg-work-list">
          {rows.map(({ label, value, href, icon: Icon, tone }) => <li key={label}>
            <Link href={href} className="tg-work-row" data-tone={tone} aria-label={`${label}: ${value}`}>
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="tg-work-label"><span>{label}</span><strong>{value}</strong></span>
                <span className="tg-work-track" aria-hidden="true"><span className="tg-work-fill" style={{ width: `${value / max * 100}%` }} /></span>
              </span>
            </Link>
          </li>)}
        </ul>
      </>}
    </figure>
  );
}
