'use client';
import { useState, useTransition } from 'react';
import type { TelegramSettings } from '@/lib/telegram/notification-settings';
import { updateNotificationSettings } from './actions';

export function NotificationSettingsForm({ initial }: { initial: TelegramSettings }) {
  return <AccountSettingsForm key={initial.identityKey} initial={initial} />;
}

function AccountSettingsForm({ initial }: { initial: TelegramSettings }) {
  const [alerts, setAlerts] = useState(initial.alerts);
  const [digest, setDigest] = useState(initial.digest);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    setMessage('');
    startTransition(async () => {
      try {
        const result = await updateNotificationSettings({ alerts, digest, identityKey: initial.identityKey });
        setMessage(result.ok ? 'Settings saved.' : result.error);
      } catch { setMessage('No connection. Please try again.'); }
    });
  }}>
    <fieldset disabled={pending} className="space-y-4">
      <label className="flex min-h-12 items-start gap-3 rounded-xl border border-[var(--tg-app-border)] p-4">
        <input type="checkbox" checked={alerts} onChange={e => { setAlerts(e.target.checked); setMessage(''); }} className="mt-1 h-5 w-5 shrink-0" />
        <span><strong>{initial.role === 'admin' ? 'Team Notifications' : 'My Orders'}</strong><span className="block text-sm mt-1">{initial.role === 'admin' ? 'New inquiries and operational updates.' : 'Payment, shipping, and order status updates. Your orders remain accessible in your profile even if notifications are off.'}</span></span>
      </label>
      {initial.role === 'admin' && <label className="flex min-h-12 items-start gap-3 rounded-xl border border-[var(--tg-app-border)] p-4">
        <input type="checkbox" checked={digest} onChange={e => { setDigest(e.target.checked); setMessage(''); }} className="mt-1 h-5 w-5 shrink-0" />
        <span><strong>Morning Digest</strong><span className="block text-sm mt-1">Daily tasks and sales summary. Sent when daily briefings are enabled by the gallery team.</span></span>
      </label>}
      <button type="submit" className="min-h-12 rounded-xl px-5 font-semibold bg-[var(--tg-theme-button-color,#b45b42)] text-[var(--tg-theme-button-text-color,#fff)] disabled:opacity-50">{pending ? 'Saving…' : 'Save'}</button>
    </fieldset>
    <p role="status" aria-live="polite" className="text-sm">{message}</p>
  </form>;
}
