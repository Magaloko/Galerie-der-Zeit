import type { BotCommand, InlineKeyboardMarkup } from "@/lib/telegram/client";

// Also registered globally before a visitor has interacted with the bot.
export const TELEGRAM_BOT_COMMANDS: BotCommand[] = [
  { command: "start",     description: "Start the bot" },
  { command: "menu",      description: "Main menu" },
  { command: "shop",      description: "Open catalog" },
  { command: "journal",   description: "Journal: guides & stories" },
  { command: "instagram", description: "Instagram feed by topic" },
  { command: "reels",     description: "Reels by category" },
  { command: "neu",       description: "New arrivals" },
  { command: "kontakt",   description: "Ask our curator" },
  { command: "help",      description: "Help & commands" },
];

const CUSTOMER_COMMANDS: BotCommand[] = [
  { command: "orders",   description: "My orders" },
  { command: "status",   description: "Order details: /status GDT-0042" },
  { command: "wishlist", description: "Saved pieces" },
];

export function publicHelpText(): string {
  return (
    `<b>What would you like to explore?</b>\n\n` +
    `<code>/journal</code> — journal: guides on silver, gemstones & hallmarks\n` +
    `<code>/instagram</code> — posts and Reels by topic\n` +
    `<code>/neu</code> — new arrivals right here in chat\n` +
    `<code>/shop</code> — catalog: photos, search & categories\n` +
    `<code>/kontakt</code> — curator contact details\n` +
    `<code>/menu</code> — main menu\n\n` +
    `Looking for something specific? Write here what you have in mind and your budget — we will forward it to our curator.\n\n` +
    `For orders and notifications, open “My Profile” in the main menu.`
  );
}

export function linkedHelpText(siteBase: string): string {
  return (
    `<b>What would you like to explore?</b>\n\n` +
    `<code>/journal</code> — journal: guides on silver, gemstones & hallmarks\n` +
    `<code>/instagram</code> — posts and Reels by topic\n` +
    `<code>/neu</code> — new arrivals right here in chat\n` +
    `<code>/shop</code> — catalog: photos, search & categories\n` +
    `<code>/orders</code> — your recent orders\n` +
    `<code>/wishlist</code> — saved pieces in Telegram\n` +
    `<code>/menu</code> — main menu\n\n` +
    `Need help choosing? Write here and we will pass your question to our curator. Contact: /kontakt.\n\n` +
    `Notification settings: /settings\n` +
    `Profile: ${siteBase}/kunde/profil\n` +
    `Disable notifications & unlink profile: /unlink`
  );
}

export function adminHelpText(siteBase: string): string {
  return (
    `<b>Galerie der Zeit — Admin Bot</b>\n\n` +
    `<code>/report</code> — overview report\n` +
    `<code>/report sales</code> — sales & top pieces\n` +
    `<code>/report ops</code> — tasks & operations queue\n` +
    `<code>/report inventory</code> — products, drafts & stock\n` +
    `<code>/report leads</code> — leads, inquiries & B2B\n` +
    `<code>/sales</code> — sales summary\n` +
    `<code>/draft</code> — latest drafts\n` +
    `<b>Tasks</b>\n` +
    `<code>/task Check showcase @tomorrow !high</code> — new task\n` +
    `<code>/tasks</code> — open tasks (done: ✓, start: ▶)\n` +
    `<code>/content</code> — discuss content; /content_stop — end session\n` +
    `<code>/content_plan topic</code> — request a content brief\n` +
    `<code>/content_test topic</code> — test brief (DM only)\n` +
    `<code>/content_status</code> — latest brief status\n` +
    `<code>/edit V-0001 price=180 currency=USD stock=1</code> — quick product edit\n` +
    `<code>/edit V-0001 publish</code> — open pre-publish review\n\n` +
    `Send photos of one piece as an album. Caption: title, then price with currency (e.g., 180 USD).\n` +
    `A hidden draft is always created first. Review photos, price, and category in the editor before publishing.\n\n` +
    `🎬 <b>Instagram Feed:</b> send a post or Reel link (with optional title or cover photo) — the bot will let you pick a category in 1 tap.\n` +
    `Add piece: ${siteBase}/tg/admin/produkte/neu\n` +
    `Instagram Feed: ${siteBase}/tg/admin/instagram\n` +
    `Admin Mini-App: ${siteBase}/tg/admin`
  );
}

export function buildCustomerMainMenu(
  siteBase: string,
  { linked = false, vip = false, kaufenAktiv = true }: { linked?: boolean; vip?: boolean; kaufenAktiv?: boolean } = {},
): InlineKeyboardMarkup {
  const app = (text: string, path: string) => ({ text, web_app: { url: siteBase + path } });
  return {
    inline_keyboard: [
      [app(kaufenAktiv ? "🛍 Catalog" : "🛍 Showcase", "/tg"), app("🎬 Feed", "/tg/instagram")],
      [app("📖 Journal", "/tg/journal"), { text: "✨ New Arrivals", callback_data: "neu" }],
      [{ text: "✉ Ask Curator", callback_data: "contact" }, app("👤 My Profile", "/tg/profil")],
      ...(linked ? [[app("📋 My Orders", "/tg/orders"), app("❤ Saved", "/tg/wunschliste")]] : []),
      ...(linked && vip ? [[app("⭐ VIP Selection", "/tg/vip")]] : []),
    ],
  };
}
const ADMIN_COMMANDS: BotCommand[] = [
  {command:'task',description:'New task: /task text'},
  {command:'tasks',description:'Open tasks'},
  {command:'katalog',description:'Product catalog'},
  {command:'settings',description:'Notification settings'},
  {command:'unlink',description:'Unlink account'},
  {command:'report',description:'Reports & tasks'},
  {command:'stats',description:'Quick analytics'},
  {command:'sales',description:'Sales'},
  {command:'draft',description:'Product drafts'},
  {command:'content',description:'Discuss content'},
  {command:'content_stop',description:'End content chat'},
  {command:'content_plan',description:'Create content plan'},
  {command:'content_test',description:'Test brief (DM only)'},
  {command:'content_status',description:'Content plan status'},
];
export function commandsForRole(role: 'guest'|'customer'|'admin'): BotCommand[] {
  if (role === "guest") return TELEGRAM_BOT_COMMANDS;
  const commands = [...TELEGRAM_BOT_COMMANDS, ...CUSTOMER_COMMANDS];
  return role === "admin" ? [...commands, ...ADMIN_COMMANDS] : commands;
}
