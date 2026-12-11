import Link from 'next/link';
import { Plus, ClipboardCheck, Users, Gem, Clock3, UserRound, Flame, ChevronDown } from 'lucide-react';
import { requireVipAdmin } from '@/lib/vip/auth';
import { listTelegramTasks } from '@/lib/db/telegram-tasks';
import { TelegramAuthGate } from '../../auth-gate';
import { AdminBack, AdminNotAllowed } from '../_ui';
import { TaskControls } from './task-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Задачи · Mini-App', robots: { index: false, follow: false } };
const labels = { offen: 'Открыта', in_arbeit: 'В работе', erledigt: 'Выполнена', abgebrochen: 'Отменена' };
const views = [['open', 'Открытые'], ['mine', 'Мои'], ['unassigned', 'Свободные'], ['completed', 'Завершённые']] as const;

export default async function TasksPage({ searchParams }: { searchParams?: Promise<{ view?: string }> }) {
  const admin = await requireVipAdmin();
  if (!admin) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  const sp = await searchParams;
  const view = views.find(([key]) => key === sp?.view)?.[0] ?? 'open';
  let tasks;
  try { tasks = await listTelegramTasks(view, admin.id); }
  catch { return <TelegramAuthGate><main className="tg-tasks p-4 pb-28"><AdminBack label="Админ" /><h1 className="tg-tasks-title">Задачи</h1><p role="alert" className="tg-tasks-error">Не удалось загрузить задачи.</p><Link href="/tg/admin/tasks" className="tg-task-ghost">Повторить загрузку</Link></main></TelegramAuthGate>; }

  const emptyText = view === 'completed' ? 'Завершённых задач пока нет'
    : view === 'mine' ? 'Вам пока не назначены задачи'
    : view === 'unassigned' ? 'Все задачи назначены'
    : 'Открытых задач нет';

  return <TelegramAuthGate><main className="tg-tasks p-4 pb-28">
    <AdminBack label="Админ" />

    <header className="tg-tasks-hero">
      <div className="tg-tasks-hero-row">
        <h1>Задачи{tasks.length > 0 && <span className="tg-tasks-count">{tasks.length}</span>}</h1>
        <Link href="/tg/admin/tasks/neu" className="tg-task-create" aria-label="Новая задача"><Plus size={16} aria-hidden="true" />Новая</Link>
      </div>
      <p>CRM · Время Алматы</p>
    </header>

    <nav aria-label="Фильтры задач" className="tg-seg">
      {views.map(([key, label]) => <Link key={key}
        href={key === 'open' ? '/tg/admin/tasks' : `/tg/admin/tasks?view=${key}`}
        className="tg-seg-item"
        aria-current={view === key ? 'page' : undefined}>{label}</Link>)}
    </nav>

    {tasks.length === 0 && <section className="tg-tasks-empty">
      <ClipboardCheck size={26} aria-hidden="true" />
      <h2>{emptyText}</h2>
      <nav aria-label="Клиенты и VIP-запросы">
        <Link href="/tg/admin/kunden"><Users size={16} aria-hidden="true" />Клиенты</Link>
        <Link href="/tg/admin/vip"><Gem size={16} aria-hidden="true" />VIP-запросы</Link>
      </nav>
    </section>}

    <div className="tg-task-list">{tasks.map(task => {
      const urgent = task.prioritaet === 'dringend' || task.prioritaet === 'hoch';
      const due = task.faellig_am
        ? new Date(task.faellig_am).toLocaleString('ru-RU', { timeZone: 'Asia/Almaty', dateStyle: 'short', timeStyle: 'short' })
        : 'Без срока';
      return <article key={task.id} className="tg-task-card">
        <div className="tg-task-top">
          <h2>{task.titel}</h2>
          <span className={`tg-pill tg-pill--${task.status}`}>{labels[task.status]}</span>
        </div>

        <div className="tg-task-facts">
          <span className="tg-fact"><Clock3 size={13} aria-hidden="true" />{due}</span>
          <span className="tg-fact"><UserRound size={13} aria-hidden="true" />{task.zugewiesen_an_name || (task.zugewiesen_an ? 'Сотрудник' : 'Не назначен')}</span>
          {urgent && <span className="tg-fact tg-fact--urgent"><Flame size={13} aria-hidden="true" />{task.prioritaet === 'dringend' ? 'Срочно' : 'Высокий'}</span>}
        </div>

        {task.beschreibung && <p className="tg-task-note">{task.beschreibung}</p>}

        {(task.customer_id || task.preview_id || task.produkt_id || task.erstellt_von_name) && <div className="tg-task-chips">
          {task.preview_id && <Link href={`/tg/admin/vip/${task.preview_id}`} className="tg-chip">VIP: {task.preview_title || 'Открыть'}</Link>}
          {task.produkt_id && <Link href={`/tg/admin/produkte/${task.produkt_id}`} className="tg-chip">Товар: {task.product_name || 'Открыть'}</Link>}
          {task.customer_id && <Link href={`/tg/admin/kunden/${task.customer_id}`} className="tg-chip">Клиент: {task.customer_name || 'Открыть'}</Link>}
          {task.erstellt_von_name && <span className="tg-chip tg-chip--plain">Создал: {task.erstellt_von_name}</span>}
        </div>}

        <details className="tg-task-edit">
          <summary><span>Изменить</span><ChevronDown size={15} aria-hidden="true" /></summary>
          <TaskControls id={task.id} status={task.status} note={task.beschreibung ?? ''} canClaim={!task.zugewiesen_an || task.zugewiesen_an === admin.id} />
        </details>
      </article>;
    })}</div>

    {tasks.length === 200 && <p className="tg-tasks-foot">Показаны первые 200 задач. Уточните фильтр.</p>}
  </main></TelegramAuthGate>;
}