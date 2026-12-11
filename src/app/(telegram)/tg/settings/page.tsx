import Link from 'next/link';
import { TelegramAuthGate } from '../auth-gate';
import { loadTelegramSettings } from '@/lib/telegram/notification-settings';
import { kontaktKanaeleLaden } from '@/lib/db/kontakt-kanaele';
import { NotificationSettingsForm } from './settings-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifications · Galerie der Zeit', robots: { index: false, follow: false } };

export default async function TelegramSettingsPage() {
  const [{ settings, failed }, { telegram_channel }] = await Promise.all([
    loadTelegramSettings().then(settings => ({ settings, failed: false }), () => ({ settings: null, failed: true })),
    kontaktKanaeleLaden(),
  ]);
  const channel = telegram_channel.replace(/^@/, '').trim();
  const channelUrl = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(channel) ? `https://t.me/${channel}` : null;
  return <TelegramAuthGate><main className="p-4 pb-28 space-y-5 text-[var(--tg-theme-text-color,#222)]">
    <Link href={settings?.role === 'admin' ? '/tg/admin' : '/tg/profil'} className="inline-flex min-h-11 items-center">← Back</Link>
    <h1 className="text-2xl font-semibold">Notifications</h1>
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Privacy</h2>
      <button type="button" data-cookie-settings className="inline-flex min-h-12 items-center underline">Analytics & cookie settings</button>
    </section>
    {settings ? <NotificationSettingsForm initial={settings} /> : <section className="space-y-3">
      <p>{failed ? 'Could not load settings. Please try again.' : 'Create or link your profile to manage order notifications.'}</p>
      <Link className="inline-flex min-h-11 items-center underline" href={failed ? '/tg/settings' : '/tg/profil'}>{failed ? 'Retry' : 'Open Profile'}</Link>
    </section>}
    <section className="border-t border-[var(--tg-app-border)] pt-5 space-y-3">
      <h2 className="text-lg font-semibold">New Arrivals</h2>
      <p className="text-sm">Channel subscriptions are separate from order notifications. You can mute or unmute new arrival alerts directly in the Telegram channel settings.</p>
      {channelUrl ? <a className="inline-flex min-h-12 items-center underline" href={channelUrl} target="_blank" rel="noopener noreferrer">Open channel & manage subscription</a> : <Link className="inline-flex min-h-12 items-center underline" href="/tg">Browse collection</Link>}
    </section>
  </main></TelegramAuthGate>;
}
