import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DeleteConversation } from './delete-conversation';
import { InboxSelection, SelectConversation } from './selection';
import { requireVipAdmin } from '@/lib/vip/auth';
import { TelegramAuthGate } from '../../auth-gate';
import { leadsListe, type LeadQuelle } from '@/lib/db/leads';
import { Search, SlidersHorizontal, MessageCircle, Send, Globe, Mail, Camera, UserRound, ChevronRight, Inbox, ArrowLeft, ArrowRight } from 'lucide-react';
import { AdminBack, AdminNotAllowed } from '../_ui';
import { SOURCE_LABELS, STATUS_LABELS, contactName, initials, messagePreview, conversationTime } from './presentation';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Сообщения · Mini-App', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
const VIEWS = [ ['open', 'Открытые'], ['new', 'Новые'], ['mine', 'Мои'], ['unassigned', 'Без ответственного'], ['all', 'Все'], ['archive', 'Архив'] ] as const;
type Filters = { view?: string; q?: string; source?: string; page?: string };

export default async function TgAdminInboxPage({ searchParams }: { searchParams?: Promise<Filters> }) {
  const admin = await requireVipAdmin();
  if (!admin) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  const sp = await searchParams ?? {};
  const view = VIEWS.find(([key]) => key === sp.view)?.[0] ?? 'open';
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 200) : '';
  const source = typeof sp.source === 'string' && Object.hasOwn(SOURCE_LABELS, sp.source) ? sp.source as LeadQuelle : undefined;
  const requestedPage = Number(sp.page ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100000) : 1;
  const href = (nextView = view, nextPage = 1) => {
    const params = new URLSearchParams();
    if (nextView !== 'open') params.set('view', nextView);
    if (q) params.set('q', q);
    if (source) params.set('source', source);
    if (nextPage > 1) params.set('page', String(nextPage));
    return '/tg/admin/inbox' + (params.size ? '?' + params.toString() : '');
  };
  let result;
  try {
    result = await leadsListe({ status: view === 'all' ? 'alle' : view === 'archive' ? 'archiviert' : view === 'new' ? 'neu' : 'offen',
      meine_user_id: view === 'mine' ? admin.id : undefined, unzugewiesen: view === 'unassigned',
      suche: q || undefined, quelle: source, seite: page, limit: 20, sortierung: 'aktualisiert' });
  } catch {
    return <TelegramAuthGate><main className="tg-inbox p-4"><AdminBack label="Назад" />
      <div className="tg-inbox-empty" role="alert"><Inbox aria-hidden="true" /><h1>Не удалось загрузить сообщения</h1><p>Проверьте соединение и попробуйте ещё раз.</p><Link href={href(view, page)}>Повторить загрузку</Link></div>
    </main></TelegramAuthGate>;
  }
  const { items } = result;
  const total = result.gesamt ?? items.length;
  const pages = result.seiten ?? 1;
  if (page > Math.max(1, pages)) redirect(href(view, Math.max(1, pages)));
  return <TelegramAuthGate><main className="tg-inbox p-4 pb-28">
    <AdminBack label="Админ" />
    <header className="tg-inbox-header">
      <div><h1 style={{ fontFamily: 'var(--font-sans)' }}>Сообщения</h1><p>Диалоги с клиентами в одном месте</p></div>
      <span className="tg-inbox-header-icon"><Inbox aria-hidden="true" /></span>
    </header>
    <form action="/tg/admin/inbox" method="get" className="tg-inbox-search" role="search">
      <input type="hidden" name="view" value={view} />
      <div className="tg-inbox-search-line"><Search aria-hidden="true" /><input type="search" name="q" aria-label="Поиск сообщений" placeholder="Имя, товар или сообщение" defaultValue={q} maxLength={200} /><button type="submit" aria-label="Найти сообщения"><ArrowRight aria-hidden="true" /></button></div>
      <details className="tg-inbox-channel-filter" open={Boolean(source)}>
        <summary><SlidersHorizontal aria-hidden="true" />{source ? SOURCE_LABELS[source] : 'Все каналы'}<ChevronRight aria-hidden="true" /></summary>
        <div><label htmlFor="inbox-source">Канал</label><select id="inbox-source" name="source" defaultValue={source ?? ''}><option value="">Все каналы</option>{Object.entries(SOURCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button type="submit">Применить</button></div>
      </details>
    </form>
    <nav aria-label="Фильтры сообщений" className="tg-inbox-tabs">{VIEWS.map(([key, label]) => <Link key={key} href={href(key)} aria-current={view === key ? 'page' : undefined}>{label}{view === key && <span>{total}</span>}</Link>)}</nav>
    <div className="tg-inbox-list-heading"><span>{q ? `Поиск: «${q}»` : VIEWS.find(([key]) => key === view)?.[1]}</span><span>Сначала последние</span></div>
    {items.length ? <InboxSelection key={`${href(view, page)}:${items.map(lead => lead.id).join(',')}`} entries={items.map(lead => ({ id: lead.id, name: contactName(lead), archived: lead.status === 'archiviert' }))}><ul className="tg-inbox-list">{items.map(lead => {
      const name = contactName(lead);
      const SourceIcon = lead.quelle === 'telegram' ? Send : lead.quelle === 'kontaktanfrage' ? Globe : lead.quelle === 'mail' ? Mail : lead.quelle?.startsWith('instagram') ? Camera : MessageCircle;
      const newMessage = lead.status === 'neu';
      const priority = lead.prioritaet === 'dringend' ? 'Срочно' : lead.prioritaet === 'hoch' ? 'Важно' : null;
      const time = lead.aktualisiert_am || lead.erstellt_am;
      return <li key={lead.id}><div className="tg-inbox-item-body"><SelectConversation id={lead.id} name={name} /><Link href={`/tg/admin/inbox/${lead.id}`} className="tg-inbox-row" data-unread={newMessage || undefined}>
        <span className="tg-inbox-avatar" aria-hidden="true" data-channel={lead.quelle}><span>{initials(name)}</span><i><SourceIcon /></i></span>
        <div className="tg-inbox-content">
          <div className="tg-inbox-row-top"><span className="tg-inbox-name text-base">{name}</span><time dateTime={time}>{conversationTime(time)}</time>{newMessage && <span className="tg-inbox-unread" aria-label="Новое сообщение" />}</div>
          <p className="tg-inbox-preview">{messagePreview(lead)}</p>
          {lead.produkt_name && <p className="tg-inbox-product">{lead.produkt_name}</p>}
          <div className="tg-inbox-row-meta"><span>{SOURCE_LABELS[lead.quelle] ?? 'Сообщение'}</span><span className="tg-inbox-owner" aria-label={`Ответственный: ${lead.zugewiesen_an_name || (lead.zugewiesen_an ? 'Сотрудник' : 'Не назначен')}`}><UserRound aria-hidden="true" />{lead.zugewiesen_an_name || (lead.zugewiesen_an ? 'Сотрудник' : 'Не назначен')}</span></div>
          {(priority || lead.status === 'in_arbeit') && <div className="tg-inbox-flags">{priority && <span data-priority="true">{priority}</span>}{lead.status === 'in_arbeit' && <span>{STATUS_LABELS[lead.status]}</span>}</div>}
        </div><ChevronRight className="tg-inbox-row-arrow" aria-hidden="true" />
      </Link><DeleteConversation id={lead.id} name={name} /></div></li>;
    })}</ul></InboxSelection> : <div className="tg-inbox-empty"><Inbox aria-hidden="true" /><h2>{q || source ? 'Ничего не найдено' : page > 1 ? 'На этой странице нет диалогов' : 'Здесь пока нет диалогов'}</h2><p>{q || source ? 'Попробуйте другое имя или измените фильтры.' : 'Новые обращения появятся здесь. Выберите другую вкладку, чтобы увидеть остальные.'}</p><Link href="/tg/admin/inbox">Сбросить фильтры</Link></div>}
    {items.length > 0 && <p className="tg-inbox-count">{(page - 1) * 20 + 1}–{(page - 1) * 20 + items.length} из {total}</p>}
    {(page > 1 || page < pages) && <nav aria-label="Страницы сообщений" className="tg-inbox-pagination">{page > 1 && <Link href={href(view, page - 1)}><ArrowLeft aria-hidden="true" />Предыдущая</Link>}{page < pages && <Link href={href(view, page + 1)}>Следующая<ArrowRight aria-hidden="true" /></Link>}</nav>}
  </main></TelegramAuthGate>;
}
