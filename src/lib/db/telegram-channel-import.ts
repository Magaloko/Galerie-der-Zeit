import { query, withTransaction } from './index';
import type { ChannelPostInput } from '@/lib/telegram/channel-import';

export interface ChannelDraft {
  id: string; account_id: number; chat_id: string; group_key: string; revision: number;
  produkt_id: string | null; reviewed_revision: number | null; changed_at: Date;
}
export interface ChannelMessage {
  message_id: number; caption: string | null; file_id: string | null; file_unique_id: string | null;
}

/** ACK only after the album and latest source message commit together. */
export async function ingestChannelPost(input: ChannelPostInput): Promise<string> {
  return withTransaction(async tx => {
    await tx.query(`INSERT INTO sebo.telegram_channel_drafts(account_id, chat_id, group_key)
      VALUES ($1,$2,$3) ON CONFLICT (account_id, chat_id, group_key) DO NOTHING`,
    [input.accountId, input.chatId, input.groupKey]);
    const { rows: [draft] } = await tx.query<ChannelDraft>(`SELECT * FROM sebo.telegram_channel_drafts
      WHERE account_id=$1 AND chat_id=$2 AND group_key=$3 FOR UPDATE`, [input.accountId, input.chatId, input.groupKey]);
    const changed = await tx.query(`INSERT INTO sebo.telegram_channel_messages AS m
      (draft_id, account_id, chat_id, message_id, source_version, update_id, caption, file_id, file_unique_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (account_id, chat_id, message_id) DO UPDATE SET
        source_version=EXCLUDED.source_version, update_id=EXCLUDED.update_id,
        caption=EXCLUDED.caption, file_id=EXCLUDED.file_id, file_unique_id=EXCLUDED.file_unique_id
      WHERE m.draft_id=EXCLUDED.draft_id
        AND (m.source_version, m.update_id) < (EXCLUDED.source_version, EXCLUDED.update_id)
      RETURNING message_id`, [draft.id, input.accountId, input.chatId, input.messageId, input.sourceVersion,
      input.updateId, input.caption, input.fileId, input.fileUniqueId]);
    if (!changed.rowCount) {
      const owner = await tx.query<{ draft_id: string }>(`SELECT draft_id FROM sebo.telegram_channel_messages
        WHERE account_id=$1 AND chat_id=$2 AND message_id=$3`, [input.accountId, input.chatId, input.messageId]);
      if (owner.rows[0]?.draft_id !== draft.id) throw new Error('source-group-conflict');
    }
    if (changed.rowCount) await tx.query(`UPDATE sebo.telegram_channel_drafts SET revision=revision+1, changed_at=now() WHERE id=$1`, [draft.id]);
    return draft.id;
  });
}

export async function channelDrafts(): Promise<Array<ChannelDraft & { captions: Array<string | null>; message_count: number }>> {
  const result = await query<ChannelDraft & { captions: Array<string | null>; message_count: number }>(`
    SELECT d.*, array_agg(m.caption ORDER BY m.message_id) AS captions, count(m.message_id)::int AS message_count
    FROM sebo.telegram_channel_drafts d JOIN sebo.telegram_channel_messages m ON m.draft_id=d.id
    GROUP BY d.id ORDER BY d.changed_at DESC LIMIT 100`);
  return result.rows;
}

export async function channelDraft(id: string) {
  const { rows: [draft] } = await query<ChannelDraft>('SELECT * FROM sebo.telegram_channel_drafts WHERE id=$1', [id]);
  if (!draft) return null;
  const { rows: messages } = await query<ChannelMessage>('SELECT message_id, caption, file_id, file_unique_id FROM sebo.telegram_channel_messages WHERE draft_id=$1 ORDER BY message_id', [id]);
  return { draft, messages };
}
