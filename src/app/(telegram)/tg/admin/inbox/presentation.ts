import type { Lead } from '@/lib/db/leads';

export const SOURCE_LABELS: Record<string, string> = {
  telegram: 'Telegram', kontaktanfrage: 'Сайт', mail: 'Почта', whatsapp: 'WhatsApp',
  instagram_dm: 'Instagram', instagram_comment: 'Instagram · комментарий', instagram_mention: 'Instagram · упоминание', manuell: 'Вручную',
};
export const STATUS_LABELS: Record<string, string> = {
  neu: 'Новое', gelesen: 'Прочитано', in_arbeit: 'В работе', beantwortet: 'Отвечено',
  qualifiziert: 'Интерес подтверждён', verloren: 'Закрыто', archiviert: 'Архив',
};
export function contactName(lead: Pick<Lead, 'kontakt_name' | 'kontakt_handle' | 'kontakt_email'>): string {
  return lead.kontakt_name?.trim() || lead.kontakt_handle?.trim() || lead.kontakt_email?.trim() || 'Новый контакт';
}
export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? '').join('').toLocaleUpperCase('ru-RU');
}
export function isServiceText(text: string): boolean {
  return /^\s*\/\s*(start|menu|help|settings|unlink)(?:@\w+)?(?:\s|$)/i.test(text)
    || /\b(?:telegram_link_token|access_token|refresh_token|password_hash|passwort_hash)\b/i.test(text);
}
export function messagePreview(lead: Pick<Lead, 'vorschau' | 'betreff'>): string {
  const parts = [lead.betreff, lead.vorschau].filter((part): part is string => Boolean(part));
  if (parts.some(isServiceText)) return parts.some(part => /^\s*\/\s*start\b/i.test(part)) ? 'Запуск бота · служебное сообщение' : 'Служебное сообщение · открыть переписку';
  const text = parts.join(' · ');
  return text.replace(/\s+/g, ' ').trim() || 'Откройте диалог, чтобы посмотреть сообщение';
}
export function conversationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'сейчас';
  if (minutes < 60) return `${minutes} мин`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} ч`;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Asia/Almaty', ...(date.getUTCFullYear() !== new Date().getUTCFullYear() ? { year: 'numeric' as const } : {}) });
}
