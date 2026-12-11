import { createHmac } from 'node:crypto';

export function localPreviewEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  if (env.LOCAL_PREVIEW !== '1') return false;
  if (env.NODE_ENV !== 'development') throw new Error('Local preview requires development mode');
  const db = new URL(env.DATABASE_URL ?? '');
  if (db.hostname !== '127.0.0.1' || db.port !== '55432' || db.pathname !== '/gdt_local_preview') {
    throw new Error('Local preview requires the isolated local database');
  }
  if (!env.LOCAL_PREVIEW_BOT_TOKEN?.startsWith('000000:local-preview-')) {
    throw new Error('Local preview requires a synthetic bot token');
  }
  return true;
}

export function localTelegramScript(env: Partial<NodeJS.ProcessEnv> = process.env): string {
  if (!localPreviewEnabled(env)) throw new Error('Local preview is disabled');
  const identities = Object.fromEntries(['customer', 'admin', 'guest'].map((role, index) => {
    const user = { id: 900000001 + index, first_name: `Local ${role}`, username: `local_${role}` };
    const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) });
    const data = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(env.LOCAL_PREVIEW_BOT_TOKEN!).digest();
    params.set('hash', createHmac('sha256', secret).update(data).digest('hex'));
    return [role, { initData: params.toString(), user }];
  }));
  return `(() => {
    if (!['localhost', '127.0.0.1'].includes(location.hostname)) return;
    const identities = ${JSON.stringify(identities)};
    const query = new URLSearchParams(location.search);
    const requested = query.get('local_role');
    if (requested && identities[requested]) sessionStorage.setItem('gdt-local-role', requested);
    const role = sessionStorage.getItem('gdt-local-role') || 'customer';
    const identity = identities[role] || identities.customer;
    const noop = () => {};
    const button = { show: noop, hide: noop, onClick: noop, offClick: noop, setText: noop, enable: noop, disable: noop, showProgress: noop, hideProgress: noop };
    const theme = query.get('local_theme') || sessionStorage.getItem('gdt-local-theme') || 'light';
    sessionStorage.setItem('gdt-local-theme', theme === 'dark' ? 'dark' : 'light');
    window.Telegram = { WebApp: {
      initData: identity.initData, initDataUnsafe: { user: identity.user }, version: '10.0', platform: 'local',
      colorScheme: theme === 'dark' ? 'dark' : 'light', themeParams: {}, viewportStableHeight: innerHeight,
      ready: noop, expand: noop, close: noop, isVersionAtLeast: () => true,
      onEvent: noop, offEvent: noop, disableVerticalSwipes: noop, enableClosingConfirmation: noop, disableClosingConfirmation: noop,
      setHeaderColor: noop, setBackgroundColor: noop, setBottomBarColor: noop,
      BackButton: { ...button }, MainButton: { ...button }, SecondaryButton: { ...button },
      HapticFeedback: { impactOccurred: noop, notificationOccurred: noop, selectionChanged: noop },
      showConfirm: (message, callback) => callback(confirm(message)),
      showAlert: (message, callback) => { alert(message); if (callback) callback(); },
      openLink: () => alert('External links are disabled in the local preview.'),
      openTelegramLink: () => alert('Telegram is simulated locally; no message was sent.'),
      openInvoice: (_, callback) => { alert('Real payments are disabled.'); if (callback) callback('cancelled'); },
    }};
  })();`;
}
