import { sendMediaGroup, sendPhoto } from './client';

export interface ChannelPhoto { message_id: number; url: string }

/** SQL uses this same order everywhere; legacy main URL is a fallback only. */
export const channelPhotosSql = `ARRAY(SELECT COALESCE(b.url_large,b.url) FROM sebo.produktbilder b
  WHERE b.produkt_id=p.id ORDER BY b.ist_hauptbild DESC,b.sortierung,b.erstellt_am,b.id) AS bilder`;

export function channelPhotoUrls(product: { bilder?: string[]; hauptbild_url?: string | null }): string[] {
  const urls = product.bilder?.length ? product.bilder : [product.hauptbild_url];
  return [...new Set(urls.filter((url): url is string => typeof url === 'string' && !!url.trim()))];
}

/** Persist each batch before the next request. A lost acknowledgement must not be retried as a new send. */
export async function sendChannelPhotos(token: string, chat: string, urls: string[], checkpoint: (photos: ChannelPhoto[]) => Promise<void>): Promise<void> {
  for (let index = 0; index < urls.length; index += 10) {
    const batch = urls.slice(index, index + 10);
    const messages = batch.length === 1
      ? [await sendPhoto(token, chat, batch[0])]
      : await sendMediaGroup(token, chat, batch);
    if (messages.length !== batch.length || messages.some(m => !Number.isSafeInteger(m.message_id) || m.message_id <= 0)) {
      throw new Error('Incomplete Telegram photo acknowledgement');
    }
    await checkpoint(messages.map((message, i) => ({ message_id: message.message_id, url: batch[i] })));
  }
}
