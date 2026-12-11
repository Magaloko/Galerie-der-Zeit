'use server';

import { requireVipAdmin } from '@/lib/vip/auth';
import { withTransaction } from '@/lib/db';
import { loadBroadcastBotToken } from '@/lib/telegram/neuheiten';
import { editMessageCaption, editMessageText } from '@/lib/telegram/client';

export async function markChannelPostSoldAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireVipAdmin();
  if (!admin) return { ok: false, error: 'Нет доступа. Откройте приложение через Telegram с учётной записью администратора.' };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { ok: false, error: 'Публикация не найдена.' };
  try {
    const token = await loadBroadcastBotToken();
    if (!token) return { ok: false, error: 'Бот не настроен.' };
    // Serialize edits and inventory changes until the bounded Telegram request finishes.
    return await withTransaction(async client => {
      const post = (await client.query<{
        state: string; message_id: number | null; chat_id: string;
        original_content: string | null; content_kind: string | null;
        sold_marked_at: string | null; eligible: boolean;
      }>(`SELECT t.*, (p.verkauft OR (p.lagerbestand <= 0 AND EXISTS (
          SELECT 1 FROM sebo.order_items i JOIN sebo.orders o ON o.id=i.order_id
          WHERE i.produkt_id=p.id AND o.bezahlt_am IS NOT NULL
            AND o.status NOT IN ('cancelled','refunded')))) AS eligible
        FROM sebo.telegram_product_posts t JOIN sebo.produkte p ON p.id=t.produkt_id
        WHERE t.id=$1 FOR UPDATE OF t,p`, [id])).rows[0];
      if (!post || post.state !== 'sent' || !post.message_id) return { ok: false, error: 'Отправка не подтверждена. Проверьте публикацию вручную в канале.' };
      if (post.sold_marked_at) return { ok: true };
      if (!post.eligible) return { ok: false, error: 'Товар ещё не продан. Обновите остаток или проверьте оплату заказа.' };
      if (!post.original_content || !['text', 'photo', 'album'].includes(post.content_kind ?? '')) return { ok: false, error: 'Исходный текст не сохранён. Отметьте «Продано» и уберите кнопки вручную в Telegram.' };
      try {
        const edit = post.content_kind === 'photo' ? editMessageCaption : editMessageText;
        await edit(token, post.chat_id, post.message_id, `${post.original_content}\n\n✓ <b>Продано</b>`, {
          parse_mode: 'HTML', reply_markup: { inline_keyboard: [] },
        });
      } catch (error) {
        // Retrying an identical edit after a timeout is safe and must reconcile success.
        if (!(error instanceof Error && /message is not modified/i.test(error.message))) {
          const message = 'Не удалось подтвердить изменение. Проверьте канал и повторите: повтор не создаёт публикацию.';
          await client.query('UPDATE sebo.telegram_product_posts SET sold_last_attempt_at=now(), sold_last_error=$2 WHERE id=$1', [id, message]);
          return { ok: false, error: message };
        }
      }
      await client.query(`UPDATE sebo.telegram_product_posts SET sold_marked_at=now(), sold_marked_by=$2,
        sold_last_attempt_at=now(), sold_last_error=NULL WHERE id=$1`, [id, admin.id]);
      return { ok: true };
    });
  } catch {
    return { ok: false, error: 'Не удалось сохранить результат. Проверьте канал и повторите действие.' };
  }
}
