"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateVipTaskAction, vipToProductDraftAction, releaseVipProductImagesAction } from "./actions";

export function VipImageRelease({ id, imageIds }: { id: string; imageIds: string[] }) {
  const [pending, start] = useTransition();
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState('');
  return <div className="space-y-3">
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Разрешаю использовать эти фото в публичном каталоге. Файлы будут перенесены в публичное хранилище товара.</label>
    <button className="tg-editor-chip min-h-11 px-4 disabled:opacity-50" disabled={!confirmed || pending || !imageIds.length} onClick={() => start(async () => {
      try {
        const result = await releaseVipProductImagesAction(id, imageIds);
        setMessage(result.ok ? 'Фото добавлены к товару. Повторная отправка не создаст копий.' : result.error ?? 'Ошибка');
      } catch { setMessage('Нет соединения. Повторите попытку.'); }
    })}>{pending ? 'Перенос фото…' : 'Использовать фото в товаре'}</button>
    <p role="status" className="text-sm">{message}</p>
  </div>;
}

export function VipTaskForm({ id, status, note, owner }: { id: string; status: string; note: string | null; owner: string | null }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  const router = useRouter();
  return <form className="space-y-3" action={data => start(async () => {
    setMessage('');
    try {
      const result = await updateVipTaskAction({ id, status: String(data.get('status')), note: String(data.get('note') ?? ''), claim: data.get('claim') === 'on' });
      setMessage(result.ok ? 'Сохранено' : result.error ?? 'Ошибка сохранения');
      if (result.ok) router.refresh();
    } catch { setMessage('Нет соединения. Повторите попытку.'); }
  })}>
    <p className="text-sm">Ответственный: {owner || 'Не назначен'}</p>
    <label className="block text-sm">Этап
      <select name="status" defaultValue={status} className="tg-editor-control min-h-11 px-3 text-base">
        <option value="offen">Новый запрос</option><option value="in_arbeit">В работе / связались</option>
        <option value="erledigt">Завершён</option><option value="abgebrochen">Закрыт без покупки</option>
      </select>
    </label>
    <label className="block text-sm">Следующий шаг / заметка
      <textarea name="note" maxLength={2000} defaultValue={note ?? ''} className="tg-editor-control min-h-20 p-3 text-base" />
    </label>
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="claim" /> Назначить мне</label>
    <button disabled={pending} className="tg-editor-chip min-h-11 px-4 font-semibold">{pending ? 'Сохранение…' : 'Сохранить задачу'}</button>
    <p role="status" className="text-sm">{message}</p>
  </form>;
}

export function VipProductTransition({ previewId }: { previewId: string }) {
  const [existingCode, setExistingCode] = useState('');
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  const router = useRouter();
  return <div className="tg-editor-card p-4 space-y-3">
    <h2 className="text-lg font-semibold">Перевести в товар</h2>
    <p className="text-sm">Создаст связанный скрытый черновик с названием, описанием и ценой. VIP-предложение будет снято с показа. Остаток — 0 до проверки поступления; фотографии остаются приватными.</p>
    <label className="block text-sm">Если товар уже внесён — укажите его артикул
      <input value={existingCode} onChange={e => setExistingCode(e.target.value)} maxLength={100} placeholder="Необязательно" className="tg-editor-control min-h-11 p-3 text-base" />
    </label>
    <button disabled={pending} className="tg-editor-chip min-h-11 px-4 font-semibold" onClick={() => start(async () => {
      try {
        const result = await vipToProductDraftAction(previewId, existingCode);
        if (result.ok && result.id) router.push(`/tg/admin/produkte/${result.id}`);
        else setMessage(result.error ?? 'Ошибка создания');
      } catch { setMessage('Нет соединения. Повторите попытку.'); }
    })}>{pending ? 'Сохранение…' : existingCode.trim() ? 'Связать существующий товар' : 'Создать связанный черновик'}</button>
    <p role="status" className="text-sm">{message}</p>
  </div>;
}
