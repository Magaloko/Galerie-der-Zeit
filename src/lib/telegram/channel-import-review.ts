import { z } from 'zod';
import { query, withTransaction } from '@/lib/db';
import { channelDraft, type ChannelDraft, type ChannelMessage } from '@/lib/db/telegram-channel-import';
import { produktDatensatzErstellen } from '@/lib/db/produkte';
import { bildEinfuegen } from '@/lib/db/bilder';
import { ProduktCreateSchema } from '@/lib/utils/validierung';
import { bildVerarbeiten } from '@/lib/storage/upload';
import { getFile, downloadTelegramFile } from './client';
import { channelImportConfig } from './channel-import';

export const ChannelReviewSchema = z.object({
  name: z.string().trim().min(2).max(200), description: z.string().max(20000),
  price: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/).refine(s => Number(s) > 0),
  currency: z.enum(['KZT', 'EUR', 'USD', 'RUB']),
  condition: z.enum(['sehr_gut', 'gut', 'akzeptabel', 'restauriert']),
  stock: z.string().regex(/^(?:0|[1-9]\d{0,4})$/).refine(s => Number(s) <= 32767),
  confirmed: z.literal(true),
});
type PreparedImage = Omit<Parameters<typeof bildEinfuegen>[0], 'produkt_id' | 'ist_hauptbild'>;
type PrepareMedia = (messages: ChannelMessage[], accountId: number) => Promise<PreparedImage[]>;

export async function prepareChannelMedia(messages: ChannelMessage[], accountId: number): Promise<PreparedImage[]> {
  if (!messages.length || messages.length > 10 || messages.some(m => !m.file_id)) throw new Error('photos-required');
  const { rows: [account] } = await query<{ access_token: string }>(
    "SELECT access_token FROM sebo.kanal_konten WHERE id=$1 AND kanal='telegram' AND aktiv=true", [accountId]);
  if (!account?.access_token) throw new Error('account-unavailable');
  const images: PreparedImage[] = [];
  for (const msg of messages) {
    const file = await getFile(account.access_token, msg.file_id!);
    if (!file.file_path || !file.file_size || file.file_size > 10 * 1024 * 1024) throw new Error('photo-size');
    const buffer = await downloadTelegramFile(account.access_token, file.file_path);
    if (!buffer.length || buffer.length > 10 * 1024 * 1024) throw new Error('photo-size');
    images.push(await bildVerarbeiten(new File([new Uint8Array(buffer)], 'channel-photo.jpg', { type: 'image/jpeg' })));
  }
  return images;
}

function assertSnapshot(draft: ChannelDraft, revision: number) {
  const config = channelImportConfig();
  if (!config || draft.account_id !== config.accountId || draft.chat_id !== config.chatId) throw new Error('import-disabled');
  if (draft.revision !== revision) throw new Error('source-changed');
  if (Date.now() - new Date(draft.changed_at).getTime() < 60000) throw new Error('album-settling');
}

/** Admin confirms facts, never publication. Network I/O is outside the fenced DB transaction. */
export async function convertChannelDraft(id: string, revision: number, rawReview: unknown, adminId: string,
  prepare: PrepareMedia = prepareChannelMedia): Promise<string> {
  const review = ChannelReviewSchema.parse(rawReview);
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('source-changed');
  const snapshot = await channelDraft(id);
  if (!snapshot) throw new Error('draft-not-found');
  assertSnapshot(snapshot.draft, revision);
  const admin = await query("SELECT id FROM sebo.benutzer WHERE id=$1 AND aktiv=true AND rolle IN ('admin','superadmin')", [adminId]);
  if (!admin.rowCount) throw new Error('admin-required');
  if (snapshot.draft.produkt_id) return snapshot.draft.produkt_id;
  const images = await prepare(snapshot.messages, snapshot.draft.account_id);
  if (!images.length || images.length !== snapshot.messages.length || images.length > 10) throw new Error('photos-required');
  const productId = await withTransaction(async tx => {
    const { rows: [draft] } = await tx.query<ChannelDraft>('SELECT * FROM sebo.telegram_channel_drafts WHERE id=$1 FOR UPDATE', [id]);
    if (!draft) throw new Error('draft-not-found');
    assertSnapshot(draft, revision);
    // Recheck role and bot activation after slow media preparation.
    const allowed = await tx.query(`SELECT b.id FROM sebo.benutzer b JOIN sebo.kanal_konten k ON k.id=$2
      WHERE b.id=$1 AND b.aktiv=true AND b.rolle IN ('admin','superadmin') AND k.aktiv=true AND k.kanal='telegram' FOR SHARE OF b,k`, [adminId, draft.account_id]);
    if (!allowed.rowCount) throw new Error('admin-or-account-unavailable');
    if (draft.produkt_id) return draft.produkt_id;
    const execute: typeof query = tx.query.bind(tx);
    const productId = await produktDatensatzErstellen(ProduktCreateSchema.parse({
      name: review.name, slug: `telegram-${id}`, beschreibung: review.description,
      preis: Number(review.price), waehrung: review.currency, zustand: review.condition, lagerbestand: Number(review.stock),
      aktiv: false, b2c_mode: 'hidden', verkauft: false, featured: false, tags: [], hauptbild_url: images[0].url,
    }), execute, adminId);
    for (const [i, image] of images.entries()) {
      await bildEinfuegen({ ...image, produkt_id: productId, alt_text: review.name, ist_hauptbild: i === 0 }, execute);
    }
    await tx.query(`UPDATE sebo.telegram_channel_drafts SET produkt_id=$2, reviewed_revision=revision,
      reviewed_by=$3, reviewed_at=now() WHERE id=$1`, [id, productId, adminId]);
    return productId;
  });
  return productId;
}
