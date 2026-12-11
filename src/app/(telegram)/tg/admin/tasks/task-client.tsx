"use client";

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateTelegramTaskAction } from './actions';

export function TaskControls({ id, status, note, canClaim }: { id: string; status: string; note: string; canClaim: boolean }) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState('');
  const [draftStatus, setDraftStatus] = useState(status);
  const [draftNote, setDraftNote] = useState(note);
  const [claim, setClaim] = useState(false);
  const router = useRouter();
  return <form className="space-y-3" onSubmit={event => { event.preventDefault(); startTransition(async () => {
    setFeedback('');
    try {
      const result = await updateTelegramTaskAction({ id, status: draftStatus, note: draftNote, claim });
      setFeedback(result.ok ? 'Сохранено' : result.error ?? 'Не удалось сохранить.');
      if (result.ok) { setClaim(false); router.refresh(); }
    } catch { setFeedback('Не удалось сохранить. Проверьте соединение и повторите попытку.'); }
  }); }}>
    <label className="block text-sm">Статус
      <select name="status" value={draftStatus} onChange={event => setDraftStatus(event.target.value)} className="tg-editor-input mt-1 w-full p-3" disabled={pending}>
        <option value="offen">Открыта</option><option value="in_arbeit">В работе</option>
        <option value="erledigt">Выполнена</option><option value="abgebrochen">Отменена</option>
      </select>
    </label>
    <label className="block text-sm">Следующий шаг / заметка
      <textarea name="note" value={draftNote} onChange={event => setDraftNote(event.target.value)} maxLength={2000} rows={3} className="tg-editor-input mt-1 w-full p-3" disabled={pending} />
    </label>
    {canClaim && <label className="flex min-h-11 items-center gap-3"><input name="claim" type="checkbox" checked={claim} onChange={event => setClaim(event.target.checked)} disabled={pending} />Назначить себе</label>}
    <button type="submit" disabled={pending} className="tg-editor-chip min-h-11 w-full p-3 font-medium">{pending ? 'Сохранение…' : 'Сохранить'}</button>
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
  </form>;
}
