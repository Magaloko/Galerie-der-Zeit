import type { ShippingNotificationStatus } from './types';

export function shippingCanRetry(status: ShippingNotificationStatus): boolean {
  return status === 'pending' || status === 'failed' || status === 'unavailable';
}

export function shippingNotificationLabel(status: ShippingNotificationStatus): string {
  return {
    pending: 'Уведомление ожидает отправки',
    sending: 'Уведомление отправляется',
    sent: 'Уведомление отправлено',
    failed: 'Уведомление не отправлено — можно повторить',
    unavailable: 'Уведомление недоступно: проверьте связь клиента с Telegram и настройки',
    uncertain: 'Результат отправки неизвестен — проверьте вручную, повторная отправка заблокирована',
    superseded: 'Уведомление заменено более новой корректировкой',
  }[status];
}

export function shippingSavedMessage(status: ShippingNotificationStatus): string {
  return `Отправка сохранена. ${shippingNotificationLabel(status)}.`;
}

export function shipmentCarrierLabel(carrier?: string | null): string {
  return carrier === 'austrian_post' ? 'Österreichische Post' : carrier === 'other' ? 'Другой перевозчик' : 'Перевозчик не указан';
}

/** Leave generated links blank in editors so a corrected number gets a new link. */
export function shippingTrackingUrlOverride(number?: string | null, url?: string | null, carrier?: string | null): string {
  if (!url) return '';
  if (carrier === 'austrian_post') {
    try {
      const parsed = new URL(url);
      if (parsed.origin === 'https://www.post.at' && parsed.pathname === '/v2/tnt/sendungssuche' &&
        parsed.searchParams.get('snr') === number?.replace(/\s+/g, '').toUpperCase() &&
        [...parsed.searchParams.keys()].length === 1 && !parsed.hash) return '';
    } catch { /* Preserve legacy custom values for correction by the seller. */ }
  }
  return url;
}
