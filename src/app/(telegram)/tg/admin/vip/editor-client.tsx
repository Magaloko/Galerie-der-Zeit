"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { VipAdminPreview } from "@/lib/db/vip";
import {
  createVipDraftAction, saveVipDraftAction, publishVipPreviewAction,
  withdrawVipPreviewAction, reorderVipImagesAction, deleteVipImageAction,
  postVipPreviewToChannelAction,
} from "./actions";

const field = "w-full rounded-[10px] border border-[var(--tg-app-border)] p-3 bg-transparent";
const button = "min-h-11 rounded-[10px] border border-[var(--tg-app-border)] px-4 py-2 disabled:opacity-40";
export const vipStatusLabel = { draft: "Черновик", visible: "Виден VIP-клиентам", withdrawn: "Снят с показа" };

export function VipCreateForm() {
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault(); setError("");
    start(async () => {
      try {
        const result = await createVipDraftAction(source);
        if (result.ok && result.id) router.push(`/tg/admin/vip/${result.id}`);
        else setError(result.error ?? "Не удалось создать черновик.");
      } catch { setError("Нет соединения. Повторите попытку."); }
    });
  }}>
    <label className="block space-y-1">Внутренняя ссылка на предложение
      <input className={field} type="url" required value={source} onChange={event => setSource(event.target.value)}
        placeholder="https://" disabled={pending} />
    </label>
    <p className="text-sm opacity-70">Ссылка видна только сотрудникам. Если она уже есть, откроется существующая карточка.</p>
    <button className={button} disabled={pending}>{pending ? "Открываем…" : "Создать / открыть черновик"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function VipEditor({ preview }: { preview: VipAdminPreview }) {
  const router = useRouter();
  const [title, setTitle] = useState(preview.title);
  const [description, setDescription] = useState(preview.description);
  const [price, setPrice] = useState(preview.vipPriceAmount === null ? "" : String(preview.vipPriceAmount));
  const [currency, setCurrency] = useState(preview.vipPriceCurrency ?? "KZT");
  const [rights, setRights] = useState(preview.imageRightsConfirmed);
  const [images, setImages] = useState(preview.imageIds);
  const [status, setStatus] = useState(preview.status);
  const [dirtyFields, setDirtyFields] = useState<Set<string>>(() => new Set());
  const dirty = dirtyFields.size > 0;
  const [lastPreview, setLastPreview] = useState(preview);
  const [needsReview, setNeedsReview] = useState(false);
  const [waitingForRefresh, setWaitingForRefresh] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  // React re-renders immediately after these guarded updates, before children
  // commit. A refresh never clobbers fields the editor explicitly changed.
  if (preview !== lastPreview) {
    setLastPreview(preview);
    setImages(preview.imageIds);
    setStatus(preview.status);
    if (!dirtyFields.has("title")) setTitle(preview.title);
    if (!dirtyFields.has("description")) setDescription(preview.description);
    if (!dirtyFields.has("price")) setPrice(preview.vipPriceAmount === null ? "" : String(preview.vipPriceAmount));
    if (!dirtyFields.has("currency")) setCurrency(preview.vipPriceCurrency ?? "KZT");
    if (!dirtyFields.has("rights")) setRights(preview.imageRightsConfirmed);
    setNeedsReview(needsReview || waitingForRefresh || preview.reviewToken !== lastPreview.reviewToken);
    setWaitingForRefresh(false);
  }
  function markDirty(fieldName: string) {
    setDirtyFields(current => new Set(current).add(fieldName));
  }

  function run(operation: () => Promise<{ ok: boolean; error?: string }>, onSuccess: () => void, success: string) {
    setMessage("");
    start(async () => {
      try {
        const result = await operation();
        if (!result.ok) { setMessage(result.error ?? "Не удалось выполнить действие."); router.refresh(); return; }
        onSuccess(); setWaitingForRefresh(true); setNeedsReview(true); setMessage(success); router.refresh();
      } catch { setMessage("Нет соединения. Обновите страницу и проверьте состояние карточки."); }
    });
  }
  function postToChannel() {
    setMessage("");
    start(async () => {
      try {
        const result = await postVipPreviewToChannelAction(preview.id);
        setMessage(result.ok
          ? "Produkt wurde im Telegram-Kanal veröffentlicht."
          : result.error ?? "Veröffentlichung im Telegram-Kanal fehlgeschlagen.");
      } catch { setMessage("Keine Verbindung. Bitte erneut versuchen."); }
    });
  }
  function move(index: number, delta: number) {
    const ordered = [...images];
    [ordered[index], ordered[index + delta]] = [ordered[index + delta], ordered[index]];
    run(() => reorderVipImagesAction(preview.id, ordered), () => {
      setImages(ordered); if (status === "visible") setStatus("draft");
    }, "Порядок фото сохранён. Для показа нужна повторная публикация.");
  }
  function upload(file: File) {
    setMessage("");
    start(async () => {
      try {
        const body = new FormData(); body.set("previewId", preview.id); body.set("file", file);
        const response = await fetch("/api/telegram/vip/images", { method: "POST", body });
        if (!response.ok) throw new Error("Upload failed");
        const result = await response.json() as { id: string };
        if (typeof result.id !== "string") throw new Error("Invalid image");
        setImages(current => [...current, result.id]); setUploadFailed(false);
        if (status === "visible") setStatus("draft");
        setWaitingForRefresh(true); setNeedsReview(true);
        setMessage("Фото загружено. Проверьте его перед публикацией."); router.refresh();
      } catch {
        setUploadFailed(true);
        setMessage("Фото не загружено. Проверьте формат и размер, затем повторите загрузку или обновите страницу.");
      }
    });
  }
  const canPublish = status === "draft" && !dirty && !pending && !uploadFailed && !waitingForRefresh && !needsReview
    && !!title.trim() && !!description.trim() && rights && images.length > 0;

  return <div className="space-y-6">
    <p role="status" className="text-sm font-medium">{vipStatusLabel[status]}</p>
    <div className="rounded-[14px] border border-[var(--tg-app-border)] p-3 space-y-1">
      <p className="text-sm opacity-70">Внутренняя ссылка — только для сотрудников</p>
      <a className="break-all underline" href={preview.sourceUrl} target="_blank" rel="noopener noreferrer">{preview.sourceUrl}</a>
    </div>
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      run(() => saveVipDraftAction(preview.id, {
        title, description, vipPriceAmount: price.trim() === "" ? null : Number(price),
        vipPriceCurrency: price.trim() === "" ? null : currency, imageRightsConfirmed: rights,
      }), () => { setDirtyFields(new Set()); setStatus("draft"); }, "Черновик сохранён. Проверьте предпросмотр и опубликуйте отдельно.");
    }}>
      <fieldset disabled={pending} className="space-y-4">
        <label className="block space-y-1">Название
          <input className={field} maxLength={200} value={title} onChange={event => { setTitle(event.target.value); markDirty("title"); }} />
        </label>
        <label className="block space-y-1">Описание и состояние
          <textarea className={field} rows={5} maxLength={20000} value={description} onChange={event => { setDescription(event.target.value); markDirty("description"); }} />
        </label>
        <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-3">
          <label className="block space-y-1">Ориентировочная цена (необязательно)
            <input className={field} type="number" inputMode="decimal" min="0.01" step="0.01" max="9999999999.99"
              value={price} onChange={event => { setPrice(event.target.value); markDirty("price"); }} />
          </label>
          <label className="block space-y-1">Валюта
            <select className={field} value={currency} onChange={event => { setCurrency(event.target.value); markDirty("currency"); }}>
              {["KZT", "EUR", "USD", "RUB"].map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <label className="flex items-start gap-3 py-2">
          <input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={rights} onChange={event => { setRights(event.target.checked); markDirty("rights"); }} />
          Подтверждаю право использования фотографий
        </label>
        <p className="text-sm opacity-70">Используйте собственные или разрешённые фото. Проверьте, что нет чужих водяных знаков и скриншотов.</p>
        <button className={button} type="submit">Сохранить черновик</button>
      </fieldset>
    </form>

    <section className="space-y-3" aria-label="Фотографии">
      <h2 style={{ color: "inherit" }} className="text-lg font-medium">Фотографии · {images.length}/10</h2>
      <label className="block space-y-1">Загрузить фото (JPEG, PNG, WebP; до 20 МБ)
        <input className={field} type="file" accept="image/jpeg,image/png,image/webp" disabled={pending || images.length >= 10}
          onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) upload(file); }} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {images.map((id, index) => <div key={id} className="min-w-0 space-y-2">
          {/* Private authenticated bytes must bypass public image optimization. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/telegram/vip/images/${id}`} alt={`Фото ${index + 1}`} className="aspect-square w-full rounded-[10px] object-cover" />
          <div className="flex flex-wrap gap-1">
            <button className={button} aria-label={`Фото ${index + 1} раньше`} disabled={pending || index === 0} onClick={() => move(index, -1)}>↑</button>
            <button className={button} aria-label={`Фото ${index + 1} позже`} disabled={pending || index === images.length - 1} onClick={() => move(index, 1)}>↓</button>
            <button className={button} disabled={pending} onClick={() => run(() => deleteVipImageAction(preview.id, id), () => {
              setImages(current => current.filter(image => image !== id)); if (status === "visible") setStatus("draft");
            }, "Фото удалено. Для показа нужна повторная публикация.")}>Удалить</button>
          </div>
        </div>)}
      </div>
    </section>

    <section aria-label="Предпросмотр для клиента" className="rounded-[14px] border border-[var(--tg-app-border)] p-4 space-y-3">
      <h2 style={{ color: "inherit" }} className="text-sm tracking-wide opacity-70">Предпросмотр для клиента</h2>
      {images[0] && <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/telegram/vip/images/${images[0]}`} alt={title || "Предмет"} className="aspect-square w-full rounded-[10px] object-cover" />
      </>}
      <h3 style={{ color: "inherit" }} className="text-xl break-words">{title || "Без названия"}</h3>
      <p className="whitespace-pre-wrap break-words">{description || "Добавьте описание"}</p>
      {price.trim() !== "" && <p>Ориентировочная цена: {price} {currency}</p>}
      <p className="text-sm opacity-70">Ещё не приобретено. Наличие и цена не гарантированы. Интерес не является заказом или резервом.</p>
    </section>
    <div className="space-y-3">
      <p className="text-sm opacity-70">Изменение текста, цены или фотографий снимает опубликованную карточку с показа. После проверки опубликуйте её снова.</p>
      {dirty && <p>Есть несохранённые изменения. Сначала сохраните черновик.</p>}
      {waitingForRefresh && <p role="status">Загружаем сохранённую карточку для проверки…</p>}
      {needsReview && !waitingForRefresh && <div className="space-y-2">
        <p>Карточка обновлена. Проверьте все фото и текст перед публикацией.</p>
        <button className={button} disabled={dirty || pending} onClick={() => setNeedsReview(false)}>Проверил обновлённую карточку</button>
      </div>}
      <div className="flex flex-col gap-3">
        <button className={button + " bg-[var(--color-coral)] text-white"} disabled={!canPublish}
          onClick={() => run(() => publishVipPreviewAction(preview.id, preview.reviewToken), () => setStatus("visible"), "Карточка опубликована для VIP.")}>Опубликовать для VIP</button>
        {status === "visible" && <button className={button} disabled={pending}
          onClick={() => run(() => withdrawVipPreviewAction(preview.id), () => setStatus("withdrawn"), "Карточка снята с показа.")}>Снять с показа</button>}
        {status === "visible" && !dirty && <button className={button} disabled={pending}
          onClick={postToChannel}>Im Telegram-Kanal veröffentlichen</button>}
      </div>
      {message && <p role="status" aria-live="polite">{message}</p>}
    </div>
  </div>;
}
