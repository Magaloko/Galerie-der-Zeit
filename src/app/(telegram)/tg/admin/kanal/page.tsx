import Link from 'next/link';
import { requireVipAdmin } from '@/lib/vip/auth';
import { query } from '@/lib/db';
import { TelegramAuthGate } from '../../auth-gate';
import { AdminBack, AdminHeader, AdminNotAllowed } from '../_ui';
import { SoldButton } from './sold-button';

export const dynamic = 'force-dynamic';
export default async function ChannelOperations() {
  if (!await requireVipAdmin()) return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  const posts = (await query<{ id: string; name: string; produkt_id: string; chat_id: string; message_id: number | null; state: string; paid: boolean; original_content: string | null; sold_marked_at: string | null; sold_last_error: string | null; media_sync_state: string; photo_count: number }>(`
    SELECT t.id, t.produkt_id, p.name, t.chat_id, t.message_id, t.state, t.original_content, t.sold_marked_at, t.sold_last_error,t.media_sync_state,
      jsonb_array_length(t.media_messages) + CASE WHEN t.content_kind='photo' THEN 1 ELSE 0 END AS photo_count,
      (p.verkauft OR (p.lagerbestand <= 0 AND EXISTS(SELECT 1 FROM sebo.order_items i JOIN sebo.orders o ON o.id=i.order_id
        WHERE i.produkt_id=p.id AND o.bezahlt_am IS NOT NULL AND o.status NOT IN ('cancelled','refunded')))) AS paid
    FROM sebo.telegram_product_posts t JOIN sebo.produkte p ON p.id=t.produkt_id
    ORDER BY paid DESC, t.posted_at DESC LIMIT 200
  `)).rows;
  return <TelegramAuthGate><main className="p-4 space-y-4 pb-28">
    <AdminBack /><AdminHeader eyebrow="Публикации" titel="Канал" />
    <p className="text-sm">Публикации, созданные после обновления. Старые сообщения без привязки нужно проверить в канале.</p>
    {posts.length === 0 && <p>Пока нет отслеживаемых публикаций.</p>}
    {posts.map(post => <article key={post.id} className="tg-editor-card p-4 space-y-3">
      <Link className="font-semibold" href={`/tg/admin/produkte/${post.produkt_id}`}>{post.name}</Link>
      <p className="text-sm">{post.sold_marked_at ? 'В канале отмечено «Продано»' : post.paid ? 'Продан — проверьте публикацию' : post.state === 'sent' ? 'Опубликован' : 'Отправка не подтверждена — требуется проверка'}</p>
      <p className="text-sm">Подтверждённых фото: {post.photo_count}</p>
      {post.media_sync_state !== 'idle' && <p role="alert" className="text-sm">{post.media_sync_state === 'sending' ? 'Отправка фото начата. Если статус не меняется, проверьте канал.' : 'Отправка фото не подтверждена. Проверьте сообщения в канале перед повтором, чтобы не создать дубликаты.'}</p>}
      {!post.sold_marked_at && post.sold_last_error && <p role="alert" className="text-sm">{post.sold_last_error}</p>}
      {!post.sold_marked_at && post.paid && post.state === 'sent' && post.message_id && (post.original_content
        ? <SoldButton id={post.id} />
        : <p className="text-sm">Исходный текст не сохранён. Отметьте «Продано» и уберите кнопки вручную в Telegram.</p>)}
      {post.message_id && /^@[a-zA-Z0-9_]+$/.test(post.chat_id) && <a className="tg-editor-chip inline-flex min-h-11 items-center px-4" href={`https://t.me/${post.chat_id.slice(1)}/${post.message_id}`} target="_blank" rel="noopener noreferrer">Открыть публикацию</a>}
    </article>)}
  </main></TelegramAuthGate>;
}
