'use client';

import { useState, useTransition } from 'react';
import type { ShippingAdminInfo } from '@/lib/shipping/types';
import { shippingCanRetry, shippingNotificationLabel } from '@/lib/shipping/presentation';

export function ShippingAdminStatus({ info, retry }: { info: ShippingAdminInfo; retry: (eventId: string) => Promise<{ ok: boolean; message?: string; error?: string }> }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  const notification = info.latestNotification;
  return <div className="space-y-2 text-sm break-words">
    {notification && <>
      <p role="status">{shippingNotificationLabel(notification.status)}</p>
      {notification.lastError && <p>{notification.lastError}</p>}
      {notification.sentAt && <p>Уведомлено: {new Date(notification.sentAt).toLocaleString('ru-RU')}</p>}
      {shippingCanRetry(notification.status) && <button type="button" className="btn-outline btn-sm" disabled={pending} onClick={() => start(async () => {
        const result = await retry(notification.eventId); setMessage(result.message ?? result.error ?? 'Готово');
      })}>Повторить уведомление</button>}
    </>}
    {message && <p role="status">{message}</p>}
    {info.history.length > 0 && <details><summary>История отправки ({info.history.length})</summary>
      <ul className="space-y-3 mt-2">{info.history.map(event => <li key={event.id}>
        <p>{new Date(event.created_at).toLocaleString('ru-RU')} · {event.kind === 'shipped' ? 'Отправлено' : 'Трекинг исправлен'} · {event.actor_email ?? 'Продавец'}</p>
        <p>Было: {JSON.stringify(event.old_data)}</p><p>Стало: {JSON.stringify(event.new_data)}</p>
      </li>)}</ul>
    </details>}
  </div>;
}
