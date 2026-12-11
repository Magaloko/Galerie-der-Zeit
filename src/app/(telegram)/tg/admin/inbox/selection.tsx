'use client';

import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArchiveRestore, LoaderCircle, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { bulkInboxAction } from './bulk-action';
import type { InboxOperation } from '@/lib/db/telegram-inbox';

type Entry = { id: string; name: string; archived: boolean };
const Selection = createContext<{ ids: string[]; pending: boolean; toggle: (id: string) => void } | null>(null);

export function SelectConversation({ id, name }: { id: string; name: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;
  return <label className="tg-inbox-select-row"><input type="checkbox" checked={selection.ids.includes(id)} disabled={selection.pending}
    aria-label={`Выбрать диалог с ${name}`} onChange={() => selection.toggle(id)} /></label>;
}

export function InboxSelection({ entries, children }: { entries: Entry[]; children: React.ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const locked = useRef(false);
  const allRef = useRef<HTMLInputElement>(null);
  const dialogRef = useFocusTrap<HTMLDivElement>(confirming);
  const titleId = useId(), descriptionId = useId();
  const router = useRouter();
  const selected = entries.filter(entry => ids.includes(entry.id));
  const all = entries.length > 0 && selected.length === entries.length;
  useEffect(() => { if (allRef.current) allRef.current.indeterminate = selected.length > 0 && !all; }, [selected.length, all]);
  useEffect(() => {
    if (!confirming) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [confirming]);

  function toggle(id: string) {
    if (locked.current) return;
    setError(''); setNotice('');
    setIds(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
  }
  async function execute(operation: InboxOperation) {
    if (locked.current || !selected.length) return;
    locked.current = true; setPending(true); setError(''); setNotice('');
    try {
      const result = await bulkInboxAction({ ids: selected.map(entry => entry.id), operation, ...(operation === 'delete' ? { confirmed: true } : {}) });
      if (!result.ok) { setError(result.error ?? 'Не удалось обработать диалоги.'); return; }
      setConfirming(false); setIds([]);
      const label = operation === 'archive' ? 'Архивировано' : operation === 'restore' ? 'Возвращено в открытые' : 'Удалено';
      setNotice(`${label}: ${result.affected ?? 0}`);
      router.refresh();
    } catch { setError('Нет соединения. Выбор сохранён — попробуйте ещё раз.'); }
    finally { locked.current = false; setPending(false); }
  }

  return <Selection.Provider value={{ ids, pending, toggle }}>
    <div className="tg-inbox-selection" data-selecting={selected.length > 0 || undefined}>
      <div className="tg-inbox-bulk" aria-label="Действия с выбранными диалогами" aria-busy={pending}>
        <label className="tg-inbox-select-all"><input ref={allRef} type="checkbox" checked={all} disabled={pending || !entries.length}
          onChange={() => { setIds(all ? [] : entries.map(entry => entry.id)); setError(''); setNotice(''); }} aria-label="Выбрать все диалоги на странице" />
          <span>{selected.length ? `Выбрано: ${selected.length}` : 'Выбрать страницу'}</span></label>
        {selected.length > 0 && <div className="tg-inbox-bulk-buttons">
          {selected.some(entry => !entry.archived) && <button type="button" disabled={pending} title="Архивировать выбранные" aria-label="Архивировать выбранные" onClick={() => execute('archive')}><Archive size={19} aria-hidden="true" /></button>}
          {selected.some(entry => entry.archived) && <button type="button" disabled={pending} title="Вернуть в открытые" aria-label="Вернуть выбранные в открытые" onClick={() => execute('restore')}><ArchiveRestore size={19} aria-hidden="true" /></button>}
          <button type="button" disabled={pending} title="Удалить выбранные" aria-label="Удалить выбранные" onClick={() => { setError(''); setConfirming(true); }}><Trash2 size={19} aria-hidden="true" /></button>
          <button type="button" disabled={pending} title="Снять выбор" aria-label="Снять выбор" onClick={() => { setIds([]); setError(''); }}><X size={19} aria-hidden="true" /></button>
        </div>}
      </div>
      {error && !confirming && <p className="tg-inbox-bulk-error" role="alert">{error}</p>}
      {notice && <p role="status" className="tg-inbox-bulk-notice">{notice}</p>}
      {children}
    </div>
    {confirming && createPortal(<div className="tg-inbox-delete-overlay">
      <div ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={pending}
        tabIndex={-1} className="tg-inbox-delete-dialog" onKeyDown={event => { if (event.key === 'Escape' && !locked.current) setConfirming(false); }}>
        <h2 id={titleId}>Удалить выбранные диалоги?</h2>
        <p>Выбрано: {selected.length}</p>
        <ul className="tg-inbox-bulk-names">{selected.map(entry => <li key={entry.id}>{entry.name}</li>)}</ul>
        <p id={descriptionId}>Диалоги, сообщения и фото будут удалены без возможности восстановления. Клиенты, заказы и исходные обращения с сайта сохранятся. В Telegram ничего не изменится.</p>
        {error && <p role="alert">{error}</p>}
        <div className="tg-inbox-delete-buttons"><button type="button" disabled={pending} onClick={() => setConfirming(false)}>Отмена</button>
          <button type="button" disabled={pending} className="tg-inbox-delete-confirm" onClick={() => execute('delete')}>
            {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}
            {pending ? 'Удаление…' : `Удалить (${selected.length})`}</button></div>
      </div>
    </div>, document.body)}
  </Selection.Provider>;
}
