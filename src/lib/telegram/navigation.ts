const GROUP_COMMANDS = new Set(['start','menu','help','rules','commands','shop','katalog','neu','new','kontakt','contact','orders','status','wishlist','unlink','report','stats','sales','draft','edit','bestellungen','order','favoriten','settings','instagram','reels','lenta','journal','zhurnal']);

/** Never forward group arguments: they may contain account-link tokens or order numbers. */
export function groupEntryUrl(text: string, username: string | null): string | null {
  const bot = username?.replace(/^@/, '');
  if (!bot || !/^[a-z0-9_]+$/i.test(bot)) return null;
  const match = /^\/([a-z]+)@([a-z0-9_]+)(?:\s|$)/i.exec(text.trim());
  if (!match || match[2].toLowerCase() !== bot.toLowerCase() || !GROUP_COMMANDS.has(match[1].toLowerCase())) return null;
  return `https://t.me/${bot}?start=menu`;
}
export function isPrivateCallback(callback: {from: {id: number}; message?: {chat: {id: number; type: string}}}): boolean {
  return callback.message?.chat.type === 'private' && callback.message.chat.id === callback.from.id && callback.from.id > 0;
}
export function parseProductStart(value: string): {id:string;intent:'item'|'ask'} | null {
  const match = /^(item|ask)_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value);
  return match ? {id:match[2],intent:match[1].toLowerCase() as 'item'|'ask'} : null;
}

/**
 * Parst öffentliche Start-Parameter für die Instagram-Bibliothek:
 *   - "instagram" | "lenta" | "reels" → /tg/instagram (bei "reels" gefiltert auf Reels)
 *   - "ig_<slug>" → /tg/instagram?kat=<slug>
 */
export function parseInstagramStart(value: string): { kategorie?: string; typ?: "reel" } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const low = trimmed.toLowerCase();
  if (low === "instagram" || low === "lenta") return {};
  if (low === "reels") return { typ: "reel" };
  const match = /^ig_([a-z0-9][a-z0-9-]{0,60})$/.exec(low);
  return match ? { kategorie: match[1] } : null;
}

/**
 * Parst öffentliche Start-Parameter für den Journal-Bereich in der Mini App:
 *   - "journal" | "zhurnal" → /tg/journal
 *   - "j_<uuid>" | "journal_<uuid>" → /tg/journal/<slug> (per DB-ID aufgelöst)
 *   - "j_<slug>" | "journal_<slug>" → /tg/journal/<slug>
 */
export function parseJournalStart(value: string): { slug?: string; id?: string } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const low = trimmed.toLowerCase();
  if (low === "journal" || low === "zhurnal") return {};
  const uuidMatch = /^(?:j|journal)_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(low);
  if (uuidMatch) return { id: uuidMatch[1] };
  const slugMatch = /^(?:j|journal)_([a-z0-9][a-z0-9-]{0,55})$/.exec(low);
  return slugMatch ? { slug: slugMatch[1] } : null;
}
