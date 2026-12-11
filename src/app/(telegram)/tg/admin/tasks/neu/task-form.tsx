'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoaderCircle, Plus } from 'lucide-react';
import { createTelegramTaskAction } from '../actions';

export function NewTaskForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const router = useRouter();
  return <form className="tg-new-task space-y-4" onSubmit={async event => {
    event.preventDefault();
    if (locked.current) return;
    const form = new FormData(event.currentTarget);
    const due = String(form.get('due') ?? '');
    const date = due ? new Date(due) : null;
    if (date && Number.isNaN(date.getTime())) { setError('Проверьте срок задачи.'); return; }
    locked.current = true; setPending(true); setError('');
    let saved = false;
    try {
      const result = await createTelegramTaskAction({ title: String(form.get('title') ?? ''), note: String(form.get('note') ?? ''),
        priority: String(form.get('priority') ?? 'normal'), due: date?.toISOString() ?? '', claim: form.get('claim') === 'on' });
      if (!result.ok) { setError(result.error ?? 'Не удалось создать задачу.'); return; }
      saved = true;
      router.push('/tg/admin/tasks'); router.refresh();
    } catch { setError('Не удалось создать задачу. Проверьте соединение и повторите попытку.'); }
    finally { if (!saved) { locked.current = false; setPending(false); } }
  }}>
    <fieldset disabled={pending} className="space-y-4">
      <label className="block">Название<input name="title" required maxLength={200} className="tg-editor-input mt-1 w-full p-3" /></label>
      <label className="block">Следующий шаг<textarea name="note" maxLength={2000} rows={3} className="tg-editor-input mt-1 w-full p-3" /></label>
      <label className="block">Срок (время устройства)<input name="due" type="datetime-local" className="tg-editor-input mt-1 w-full p-3" /></label>
      <label className="block">Приоритет<select name="priority" defaultValue="normal" className="tg-editor-input mt-1 w-full p-3"><option value="niedrig">Низкий</option><option value="normal">Обычный</option><option value="hoch">Высокий</option><option value="dringend">Срочный</option></select></label>
      <label className="flex min-h-11 items-center gap-3"><input name="claim" type="checkbox" defaultChecked />Назначить себе</label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap items-center gap-4"><button type="submit" className="tg-task-create" disabled={pending}>{pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}{pending ? 'Создание…' : 'Создать задачу'}</button><Link href="/tg/admin/tasks">Отмена</Link></div>
  </form>;
}
