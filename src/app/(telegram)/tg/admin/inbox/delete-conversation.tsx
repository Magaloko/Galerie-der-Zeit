'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { LoaderCircle, Trash2 } from 'lucide-react';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { deleteTelegramConversationAction } from './delete-action';

export function DeleteConversation({ id, name, returnToList = false }: { id: string; name: string; returnToList?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const dialogRef = useFocusTrap<HTMLDivElement>(open);
  const titleId = useId();
  const descriptionId = useId();
  const router = useRouter();
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  async function remove() {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError('');
    try {
      const result = await deleteTelegramConversationAction({ id, confirmed: true });
      if (!result.ok) {
        setError(result.error ?? 'Не удалось удалить диалог. Попробуйте ещё раз.');
        return;
      }
      setOpen(false);
      if (returnToList) router.replace('/tg/admin/inbox');
      else router.refresh();
    } catch {
      setError('Нет соединения. Проверьте сеть и попробуйте ещё раз.');
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return <>
    <button type="button" className="tg-inbox-delete" title="Удалить диалог" aria-label={`Удалить диалог с ${name}`}
      onClick={() => { setError(''); setOpen(true); }}><Trash2 aria-hidden="true" size={18} /></button>
    {open && createPortal(<div className="tg-inbox-delete-overlay">
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
        aria-busy={pending} tabIndex={-1} ref={dialogRef} className="tg-inbox-delete-dialog"
        onKeyDown={event => { if (event.key === 'Escape' && !locked.current) setOpen(false); }}>
        <h2 id={titleId}>Удалить диалог?</h2>
        <p className="tg-inbox-delete-name">{name}</p>
        <p id={descriptionId}>Диалог, его сообщения и фото будут удалены из CRM без возможности восстановления. Клиент, заказы и исходное обращение с сайта сохранятся. Переписка в Telegram не изменится.</p>
        {error && <p role="alert">{error}</p>}
        <div className="tg-inbox-delete-buttons">
          <button type="button" disabled={pending} onClick={() => setOpen(false)}>Отмена</button>
          <button type="button" disabled={pending} onClick={remove} className="tg-inbox-delete-confirm">
            {pending ? <LoaderCircle aria-hidden="true" size={18} className="animate-spin" /> : <Trash2 aria-hidden="true" size={18} />}
            {pending ? 'Удаление…' : 'Удалить диалог'}
          </button>
        </div>
      </div>
    </div>, document.body)}
  </>;
}
