import type { InlineKeyboardMarkup } from './client';
export function buildAdminMainMenu(siteBase: string): InlineKeyboardMarkup {
  const app = (text: string, path: string) => ({text, web_app:{url:siteBase+path}});
  return {inline_keyboard:[
    [app("➕ Добавить товар", "/tg/admin/produkte/neu")],
    [app('☀ Сегодня','/tg/admin'),app('✉ Входящие','/tg/admin/inbox')],
    [app('🕯 Товары','/tg/admin/produkte'),app('📣 Канал','/tg/admin/kanal')],
    [{text:'➕ Добавить рилс',callback_data:'igadd'},app('🎬 Лента','/tg/admin/instagram')],
    [app('📦 Заказы','/tg/admin/orders'),app('⭐ VIP-подборка','/tg/admin/vip')],
    [app('👥 Клиенты','/tg/admin/kunden'),app('📊 Статистика','/tg/admin/statistik')],
    [{text:'🗂 Задачи',callback_data:'tasks'},{text:'📋 Отчёт',callback_data:'report'}],
    [{text:'📝 Черновики',callback_data:'drafts'},{text:'❓ Помощь',callback_data:'help'}],
  ]};
}
