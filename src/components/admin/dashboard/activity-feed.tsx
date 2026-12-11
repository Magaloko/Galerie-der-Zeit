import Link from 'next/link';
import { Activity, ArrowRight, ShoppingBag, CreditCard, Truck, UserPlus, Mail, Package, Inbox, ListTodo } from 'lucide-react';
import type { AktivitaetsEintrag, AktivitaetsTyp } from '@/lib/db/dashboard-v2';

const icons: Record<AktivitaetsTyp, React.ElementType> = {
  order_created: ShoppingBag, order_paid: CreditCard, order_shipped: Truck,
  customer_registered: UserPlus, kontakt_received: Mail, lead_received: Mail, product_added: Package,
};

export function ActivityFeed({ eintraege }: { eintraege: AktivitaetsEintrag[] }) {
  return <section className="classic-dashboard-section">
    <header className="dashboard-section-heading"><h2><Activity size={20} aria-hidden="true"/>Активность · 24 ч</h2></header>
    {eintraege.length ? <ol className="dashboard-activity-list">{eintraege.map((entry, index) => {
      const Icon = icons[entry.typ];
      const content = <><span className="dashboard-activity-icon"><Icon size={18} aria-hidden="true"/></span><div style={{minWidth:0}}><p className="dashboard-activity-title">{entry.titel}</p><div className="dashboard-activity-meta"><time dateTime={entry.zeitstempel}>{relativeTime(entry.zeitstempel)}</time>{entry.detail && <span>{entry.detail}</span>}</div></div></>;
      return <li className="dashboard-activity-item" key={`${entry.typ}:${entry.zeitstempel}:${index}`}>{entry.href ? <Link className="dashboard-activity-content" href={entry.href}>{content}</Link> : <div className="dashboard-activity-content">{content}</div>}</li>;
    })}</ol> : <p className="dashboard-orders-empty">За последние 24 часа событий нет</p>}
    <nav className="dashboard-shortcuts" aria-label="Рабочие разделы">
      <Link href="/admin/leads"><Inbox size={18}/>Входящие<ArrowRight size={16}/></Link>
      <Link href="/admin/produkte"><Package size={18}/>Товары<ArrowRight size={16}/></Link>
      <Link href="/admin/crm/tasks"><ListTodo size={18}/>Задачи<ArrowRight size={16}/></Link>
    </nav>
  </section>;
}

function relativeTime(iso:string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} мин назад`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} ч назад`;
  return new Date(iso).toLocaleString('ru-RU', {timeZone:'Asia/Almaty', dateStyle:'short', timeStyle:'short'});
}
