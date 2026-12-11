import { requireVipAdmin } from '@/lib/vip/auth';
import { TelegramAuthGate } from '../../../auth-gate';
import { AdminBack, AdminHeader, AdminNotAllowed } from '../../_ui';
import { NewTaskForm } from './task-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Новая задача · Mini-App', robots: { index: false, follow: false } };

export default async function NewTaskPage() {
  const admin = await requireVipAdmin();
  if (!admin) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  return <TelegramAuthGate><main className="p-4 pb-28">
    <AdminBack href="/tg/admin/tasks" label="Задачи" />
    <AdminHeader eyebrow="CRM" titel="Новая задача" />
    <NewTaskForm />
  </main></TelegramAuthGate>;
}
