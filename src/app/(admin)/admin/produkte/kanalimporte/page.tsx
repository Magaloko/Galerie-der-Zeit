import Link from 'next/link';
import { requireAdminSession } from '@/lib/auth/config';
import { channelDrafts } from '@/lib/db/telegram-channel-import';
import { captionSuggestion, channelImportConfig } from '@/lib/telegram/channel-import';

export const dynamic = 'force-dynamic';
export default async function Page() {
  const session = await requireAdminSession();
  if (!session?.user?.id) throw new Error('unauthorized');
  const config = channelImportConfig();
  // Safe before migration/activation: no new table reads while disabled.
  const drafts = config ? await channelDrafts() : [];
  return <main className="max-w-3xl space-y-5 font-sans text-base">
    <Link href="/admin/produkte/entwuerfe" className="underline">← Черновики товаров</Link>
    <h1 className="text-2xl font-semibold">Импорт из Telegram-канала</h1>
    <p>Сначала проверьте оригинал, фото и данные. Затем сохраните скрытый черновик товара. Публикация — отдельное действие в редакторе товара.</p>
    {!config && <p>Импорт пока отключён. Записи канала не обрабатываются.</p>}
    {config && !drafts.length && <p>Записей пока нет. Здесь появятся новые записи после включения импорта.</p>}
    <ul className="space-y-3">{drafts.map(d => <li key={d.id} className="rounded-xl border p-4 space-y-2">
      <Link href={`/admin/produkte/kanalimporte/${d.id}`} className="block py-2 font-semibold underline">{captionSuggestion(d.captions).name || 'Без названия'}</Link>
      <p>{d.message_count} сообщ. · {d.produkt_id ? d.reviewed_revision !== d.revision ? 'Источник изменился — сравните с товаром' : 'Скрытый черновик создан' : 'Нужна проверка'}</p>
    </li>)}</ul>
    {drafts.length === 100 && <p>Показаны последние 100 записей.</p>}
  </main>;
}
