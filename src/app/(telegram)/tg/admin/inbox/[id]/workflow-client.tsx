"use client";
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateTelegramLeadAction } from './actions';

export function LeadWorkflow({ id, status, canClaim }: { id: string; status: string; canClaim: boolean }) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState('');
  const [draftStatus, setDraftStatus] = useState(status);
  const [note, setNote] = useState('');
  const [claim, setClaim] = useState(false);
  const router = useRouter();
  return <form className="tg-editor-card p-4 space-y-3 mb-5" onSubmit={event => { event.preventDefault(); startTransition(async () => {
    setFeedback('');
    try {
      const result = await updateTelegramLeadAction({ id, status: draftStatus, note, claim });
      setFeedback(result.ok ? 'Сохранено' : result.error ?? 'Не удалось сохранить.');
      if (result.ok) { setNote(''); setClaim(false); router.refresh(); }
    } catch { setFeedback('Не удалось сохранить. Проверьте соединение и повторите попытку.'); }
  }); }}>
    <h2 className="text-lg font-semibold">Работа с сообщением</h2>
    <label className="block text-sm">Статус
      <select name="status" value={draftStatus} onChange={event => setDraftStatus(event.target.value)} disabled={pending} className="tg-editor-input w-full mt-1 p-3">
        <option value="neu">Новое</option><option value="gelesen">Прочитано</option><option value="in_arbeit">В работе</option>
        <option value="beantwortet">Отвечено</option><option value="qualifiziert">Квалифицировано</option>
        <option value="verloren">Закрыто без продажи</option><option value="archiviert">Архив</option>
      </select>
    </label>
    {canClaim && <label className="flex items-center gap-3 min-h-11"><input type="checkbox" name="claim" checked={claim} onChange={event => setClaim(event.target.checked)} disabled={pending} />Назначить себе</label>}
    <label className="block text-sm">Следующий шаг · внутренняя заметка
      <textarea name="note" value={note} onChange={event => setNote(event.target.value)} maxLength={2000} rows={3} disabled={pending} className="tg-editor-input mt-1 w-full p-3" />
    </label>
    <p className="text-sm text-[var(--tg-app-label)]">Заметка видна только сотрудникам. Клиенту она не отправляется.</p>
    <button type="submit" disabled={pending} className="tg-editor-chip w-full min-h-11 p-3 font-medium">{pending ? 'Сохранение…' : 'Сохранить работу'}</button>
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
  </form>;
}
