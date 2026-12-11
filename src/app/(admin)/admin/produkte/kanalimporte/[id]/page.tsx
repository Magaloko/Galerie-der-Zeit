import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSession } from '@/lib/auth/config';
import { channelDraft } from '@/lib/db/telegram-channel-import';
import { captionSuggestion, channelImportConfig } from '@/lib/telegram/channel-import';
import { createChannelShopDraft } from '../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 180;

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireAdminSession();
  if (!session?.user?.id) throw new Error('unauthorized');
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const config = channelImportConfig();
  if (!config) return <main className="max-w-2xl space-y-6 font-sans text-base">
    <Link href="/admin/produkte/kanalimporte" className="underline">← Импорт из канала</Link>
    <h1 className="text-2xl font-semibold">Проверка записи из канала</h1>
    <p role="status">Импорт пока отключён. Записи канала не обрабатываются.</p>
  </main>;
  const snapshot = await channelDraft(id);
  if (!snapshot) notFound();
  const { draft, messages } = snapshot;
  const enabled = config?.accountId === draft.account_id && config?.chatId === draft.chat_id;
  const suggestion = captionSuggestion(messages.map(m => m.caption));
  // eslint-disable-next-line react-hooks/purity -- Dynamic server page: request-time eligibility; revalidated under DB lock on submit.
  const settled = Date.now() - new Date(draft.changed_at).getTime() >= 60000;
  const ready = enabled && messages.length > 0 && messages.length <= 10 && messages.every(m => m.file_id) && settled;
  const error = (await searchParams).error;
  const inputClass = 'block w-full rounded-lg border p-3 text-base bg-[var(--color-paper)] text-[var(--color-ink)]';
  return <main className="max-w-2xl space-y-6 font-sans text-base">
    <Link href="/admin/produkte/kanalimporte" className="underline">← Импорт из канала</Link>
    <h1 className="text-2xl font-semibold">Проверка записи из канала</h1>
    <p>Получено сообщений: {messages.length}. Альбом может быть неполным: откройте оригинал и проверьте все фото. Записи из канала не публикуются в магазине автоматически.</p>
    {messages.map(m => <section key={m.message_id} className="rounded-xl border p-4 space-y-2">
      <a className="underline" href={`https://t.me/c/${draft.chat_id.slice(4)}/${m.message_id}`} target="_blank" rel="noreferrer">Открыть оригинал #{m.message_id}</a>
      <p>{m.file_id ? 'Фото получено' : 'Нет поддерживаемого фото — создание товара заблокировано'}</p>
      <pre className="whitespace-pre-wrap break-words font-sans">{m.caption ?? 'Без подписи'}</pre>
    </section>)}
    {draft.produkt_id ? <section className="rounded-xl border p-4 space-y-3">
      <p>{draft.reviewed_revision !== draft.revision ? 'Источник изменился после проверки. Товар НЕ изменён. Сравните оригинал и внесите изменения вручную.' : 'Скрытый черновик создан. Публикация — отдельное действие после проверки товара.'}</p>
      <Link className="underline" href={`/admin/produkte/${draft.produkt_id}`}>Открыть товар</Link>
    </section> : <>
      {!enabled && <p role="status">Импорт отключён или эта запись относится к другому каналу/боту.</p>}
      {!ready && enabled && <p role="status">Подождите минимум минуту после последнего изменения и убедитесь, что все сообщения содержат обычные фото (не более 10).</p>}
      {suggestion.conflict && <p role="status">В альбоме разные подписи. Сверьте название, описание и цену вручную.</p>}
      {error && <p role="alert">Черновик не создан. Проверьте поля, обновите страницу и повторите. Если источник изменился или фото недоступны, требуется новая проверка. Автопубликации нет.</p>}
      <form action={createChannelShopDraft} className="space-y-4">
        <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={draft.revision}/>
        <label className="block">Название<input className={inputClass} name="name" defaultValue={suggestion.name} minLength={2} maxLength={200} required/></label>
        <label className="block">Описание<textarea className={inputClass} name="description" defaultValue={suggestion.description} maxLength={20000} rows={6}/></label>
        <label className="block">Цена (проверьте, десятичный разделитель — точка)<input className={inputClass} name="price" inputMode="decimal" defaultValue={suggestion.price ?? ''} required/></label>
        <label className="block">Валюта<select className={inputClass} name="currency" defaultValue={suggestion.currency ?? ''} required><option value="" disabled>Выберите валюту</option>{['KZT','EUR','USD','RUB'].map(c => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="block">Состояние<select className={inputClass} name="condition" defaultValue="" required><option value="" disabled>Укажите после проверки</option><option value="sehr_gut">Очень хорошее</option><option value="gut">Хорошее</option><option value="akzeptabel">Приемлемое</option><option value="restauriert">Отреставрировано</option></select></label>
        <label className="block">Количество<input className={inputClass} name="stock" type="number" min="0" max="32767" step="1" required/></label>
        <label className="flex items-start gap-3 py-3"><input name="confirmed" type="checkbox" required className="mt-1 size-5"/>Я проверил(а) все фото, права на изображения, полноту альбома и сведения о товаре. Сохранить только скрытый черновик, не публиковать.</label>
        <button className="rounded-lg border px-5 py-3 disabled:opacity-50" type="submit" disabled={!ready}>Сохранить скрытый черновик</button>
      </form>
    </>}
  </main>;
}
