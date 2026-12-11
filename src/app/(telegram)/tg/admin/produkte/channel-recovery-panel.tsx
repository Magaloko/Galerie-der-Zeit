import type { ChannelRecoveryPost } from '@/lib/telegram/product-channel-recovery';

export function ChannelRecoveryPanel({ posts,canPublish,disabled,onRecover }: {
  posts: ChannelRecoveryPost[]; canPublish: boolean; disabled: boolean; onRecover: (intent: 'delete' | 'publish') => void;
}) {
  const ready = posts.length > 0 && posts.every(post => ['sent','uncertain'].includes(post.state) && post.media_sync_state !== 'sending');
  return <section aria-label="Старая публикация в канале" className="space-y-3 rounded-xl border p-3" style={{ borderColor:'var(--tg-app-border)' }}>
    <p className="text-sm">Сначала удалите старый пост и все его фотографии в Telegram. Затем подтвердите нужное действие здесь. Новый пост появится только при выборе «Опубликовать заново».</p>
    {posts.map((post,index) => /^@[a-zA-Z0-9_]+$/.test(post.chat_id) && <a key={post.id}
      href={`https://t.me/${post.chat_id.slice(1)}${post.message_id ? `/${post.message_id}` : ''}`} target="_blank" rel="noopener noreferrer"
      className="tg-editor-chip flex min-h-11 items-center px-3 py-2 text-sm">
      {post.message_id ? 'Открыть старую публикацию' : 'Открыть канал и найти старые фото'}{posts.length > 1 ? ` ${index+1}` : ''}
    </a>)}
    {!ready && <p role="status" className="text-sm">Отправка ещё выполняется. Дождитесь её завершения и обновите страницу перед проверкой канала.</p>}
    <button type="button" disabled={disabled || !ready} onClick={() => onRecover('delete')} className="tg-editor-chip flex min-h-11 w-full items-center justify-center px-3 py-2 text-sm disabled:opacity-40">Старое удалено — удалить товар</button>
    {canPublish && <button type="button" disabled={disabled || !ready} onClick={() => onRecover('publish')} className="tg-editor-chip flex min-h-11 w-full items-center justify-center px-3 py-2 text-sm disabled:opacity-40">Старое удалено — опубликовать заново</button>}
  </section>;
}
