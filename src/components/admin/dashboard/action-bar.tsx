import Link from 'next/link';
import { ArrowRight, CheckCircle2, CircleAlert } from 'lucide-react';
import type { AktionsItem } from '@/lib/db/dashboard-v2';

export function ActionBar({ items }: { items: AktionsItem[] | null }) {
  if (items === null) return <section aria-label="Сегодня важно"><h2 className="text-base font-semibold mb-3">Сегодня важно</h2><p role="alert">Не удалось загрузить обращения. Обновите страницу.</p></section>;
  const actions = items.filter(item => !item.schluessel.startsWith('stock-'));
  return <section aria-label="Сегодня важно">
    <h2 className="text-base font-semibold mb-3">Сегодня важно</h2>
    {actions.length === 0 ? <p className="flex items-center gap-2 text-sm py-3" style={{color:'#596b76'}}><CheckCircle2 size={18} aria-hidden="true" />Нет ожидающих действий</p> :
      <div className="classic-action-list">{actions.map(item => <Link className="classic-action-row" href={item.href} key={item.schluessel}>
        {item.urgency !== 'info' && <CircleAlert size={18} className="shrink-0" style={{color:'#a44823'}} aria-hidden="true" />}
        <span>{item.label}</span><span className="classic-action-count">{item.count}</span><ArrowRight size={16} className="shrink-0" aria-hidden="true" />
      </Link>)}</div>}
  </section>;
}
