"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Loader2, Star, Trash2, Plus, Eye, EyeOff, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, PencilLine, FileText, MapPin, SlidersHorizontal, Gem, type LucideIcon } from "lucide-react";
import {
  produktVollEditAction, produktBildUploadAction, produktBildLoeschenAction,
  produktHauptbildAction, produktBildSortierenAction, produktInKanalTgAction,
} from "../../actions";
import { formatPreis } from "@/lib/utils/preis";
import { haptic } from "../../../fx";
import { buildProduktUpdate, productInputName, publicationMissing, type ProduktEditorData } from "./editor-model";
import { produktEntfernenAction } from '../delete-action';

interface ProduktData extends ProduktEditorData {
  id: string; slug: string; artikel_code: string | null;
}
interface Bild { id: string; url: string; urlFull: string; ist_hauptbild: boolean }
type ProductAction = "save" | "publish" | "hide" | "delete";
type ActionResult = { ok: true; message?: string; warning?: string } | { ok: false; error: string };

const ZUSTAND_OPT: { v: ProduktEditorData["zustand"]; l: string }[] = [
  { v: "sehr_gut", l: "Отличное" }, { v: "gut", l: "Хорошее" },
  { v: "akzeptabel", l: "Приемлемое" }, { v: "restauriert", l: "Реставрировано" },
];
const CURRENCIES = [
  { v: "KZT", l: "₸ KZT" }, { v: "EUR", l: "€ EUR" },
  { v: "USD", l: "$ USD" }, { v: "RUB", l: "₽ RUB" },
];
const ERA_PRESETS = ["1920-е", "1930-е", "1950-е", "1960-е", "1970-е", "1980-е", "1990-е"];
const iconButton = "tg-editor-chip min-h-11 min-w-11 flex items-center justify-center rounded-lg disabled:opacity-35";
const actionButton = "min-h-11 flex-1 flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm! font-semibold disabled:opacity-40";
const publicationChecks = [
  { label: "Фото", missing: "Добавьте фото" },
  { label: "Цена", missing: "Укажите цену" },
  { label: "Категория", missing: "Выберите категорию" },
  { label: "Название", missing: "Укажите название" },
];

export function ProduktEditor({ produkt, bilder: bilderInit, kategorien, channelError = null, intake = { pending: 0, failed: 0 } }: {
  produkt: ProduktData;
  bilder: Bild[];
  intake?: { pending: number; failed: number };
  channelError?: string | null;
  kategorien: { id: number; name: string }[];
}) {
  const router = useRouter();
  const initialProduct = { ...produkt, name: productInputName(produkt.name) };
  const [f, setF] = useState<ProduktData>(initialProduct);
  const [tagsInput, setTagsInput] = useState(() => produkt.tags.join(", "));
  const [baseline, setBaseline] = useState(() => JSON.stringify(buildProduktUpdate(initialProduct)));
  // A refreshed server gallery replaces local image mutations, without resetting edited fields.
  const [imageState, setImageState] = useState({ source: bilderInit, items: bilderInit });
  const bilder = imageState.source === bilderInit ? imageState.items : bilderInit;
  const setBilder = (items: Bild[]) => setImageState({ source: bilderInit, items });
  const [pendingAction, setPendingAction] = useState<ProductAction | "image" | "upload" | null>(null);
  const actionLock = useRef(false);
  const [reviewSnapshot, setReviewSnapshot] = useState<string | null>(null);
  const [channelState, setChannelState] = useState<"idle" | "sending" | "sent">("idle");
  const [flash, setFlash] = useState<{ t: "ok" | "err"; m: string } | null>(channelError ? { t: 'err', m: channelError } : null);
  const [uploadProg, setUploadProg] = useState<{ done: number; total: number } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const blockersId = useId();
  const dirty = JSON.stringify(buildProduktUpdate(f)) !== baseline;
  const pending = pendingAction !== null;
  const fehlt = [...publicationMissing(f, bilder.length), ...(intake.pending > 0 ? [`Обрабатываются фото: ${intake.pending}. Дождитесь завершения.`] : [])];
  const currentSnapshot = JSON.stringify([buildProduktUpdate(f), bilder.map(b => [b.id, b.ist_hauptbild]), intake.pending, intake.failed]);
  const reviewing = reviewSnapshot === currentSnapshot;
  const storefrontVisible = f.aktiv && f.b2c_mode === "visible";
  const storefrontTeaser = f.aktiv && f.b2c_mode === "teaser";
  const storefrontExposed = storefrontVisible || storefrontTeaser;
  const upd = <K extends keyof ProduktData>(key: K, value: ProduktData[K]) => setF(s => ({ ...s, [key]: value }));
  const confirmInstagramNavigation = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (dirty && !window.confirm("Есть несохранённые изменения. Перейти без сохранения?")) event.preventDefault();
  };

  useEffect(() => {
    if (!dirty) {
      delete document.documentElement.dataset.editorDirty;
      return;
    }
    document.documentElement.dataset.editorDirty = "true";
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      delete document.documentElement.dataset.editorDirty;
    };
  }, [dirty]);

  const removeProduct = async () => {
    if (actionLock.current || !window.confirm(`Удалить «${produkt.name}» навсегда?\n\nКарточка и её фотографии исчезнут из каталога. Восстановить товар нельзя. Публикации в канале управляются отдельно.${dirty ? '\nНесохранённые изменения будут потеряны.' : ''}`)) return;
    actionLock.current = true;
    setPendingAction('delete');
    setFlash(null);
    try {
      const result = await produktEntfernenAction({ id: produkt.id, name: produkt.name, confirmed: true });
      if (!result.ok) { setFlash({ t: 'err', m: result.error! }); return; }
      delete document.documentElement.dataset.editorDirty;
      haptic('success');
      router.replace('/tg/admin/produkte?deleted=1');
    } catch {
      setFlash({ t: 'err', m: 'Не удалось удалить товар. Попробуйте ещё раз.' });
    } finally {
      actionLock.current = false;
      setPendingAction(null);
    }
  };

  const persist = async (action: Exclude<ProductAction, 'delete'>) => {
    if (actionLock.current || (action === "publish" && fehlt.length > 0)) return;
    actionLock.current = true;
    setPendingAction(action);
    setFlash(null);
    const visibility = action === "save" ? { aktiv: f.aktiv, b2c_mode: f.b2c_mode }
      : { aktiv: action === "publish", b2c_mode: action === "publish" ? "visible" as const : "hidden" as const };
    const payload = buildProduktUpdate(f, visibility);
    try {
      const result = action === "publish"
        ? await produktVollEditAction(f.id, payload, bilder.map(b => b.id))
        : await produktVollEditAction(f.id, payload);
      if (!result.ok) {
        setFlash({ t: "err", m: result.error });
        if (action === "publish") { setReviewSnapshot(null); router.refresh(); }
        return;
      }
      // Preserve edits entered during the request. Only submitted fields become the baseline.
      setF(current => ({ ...current, ...visibility }));
      setBaseline(JSON.stringify(payload));
      setReviewSnapshot(null);
      if (result.channelSynced === true) setChannelState('sent');
      else if (result.channelSynced === false) setChannelState('idle');
      setFlash(result.warning ? { t: 'err', m: result.warning } : { t: "ok", m: action === "publish" ? "Опубликовано" : action === "hide" ? "Скрыто с витрины" : f.aktiv ? "Сохранено" : "Сохранено · черновик" });
      haptic("success");
      router.refresh();
    } catch {
      setFlash({ t: "err", m: "Не удалось сохранить изменения. Попробуйте ещё раз." });
    } finally {
      actionLock.current = false;
      setPendingAction(null);
    }
  };

  const shareInChannel = async () => {
    if (actionLock.current || dirty || !storefrontVisible || channelState === "sent") return;
    actionLock.current = true;
    setChannelState("sending");
    setFlash(null);
    try {
      const result = await produktInKanalTgAction(f.id);
      if (!result.ok) { setChannelState("idle"); setFlash({ t: "err", m: result.error }); return; }
      setChannelState("sent");
      setFlash({ t: "ok", m: result.message ?? "Отправлено в канал" });
    } catch {
      setChannelState("idle");
      setFlash({ t: "err", m: "Не удалось отправить в канал. Товар сохранён; попробуйте ещё раз." });
    } finally { actionLock.current = false; }
  };

  const imageAction = async (operation: () => Promise<ActionResult>, onSuccess: () => void, message: string) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setPendingAction("image");
    setFlash(null);
    try {
      const result = await operation();
      if (!result.ok) { setFlash({ t: "err", m: result.error }); return; }
      onSuccess();
      if (result.warning) setChannelState('idle');
      setFlash(result.warning ? { t: 'err', m: result.warning } : { t: "ok", m: message });
      haptic("light");
      router.refresh();
    } catch {
      setFlash({ t: "err", m: "Не удалось изменить фотографии. Попробуйте ещё раз." });
    } finally {
      actionLock.current = false;
      setPendingAction(null);
    }
  };
  const delBild = (id: string) => {
    if (actionLock.current || !window.confirm("Удалить это фото? Это действие нельзя отменить.")) return;
    void imageAction(() => produktBildLoeschenAction(id, f.id),
      () => setBilder(bilder.filter(b => b.id !== id)), "Фото удалено");
  };
  const setMain = (bild: Bild) => void imageAction(() => produktHauptbildAction(bild.id, f.id, bild.urlFull),
    () => setBilder(bilder.map(b => ({ ...b, ist_hauptbild: b.id === bild.id }))), "Главное фото обновлено");
  const moveBild = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= bilder.length) return;
    const next = [...bilder];
    [next[index], next[target]] = [next[target], next[index]];
    void imageAction(() => produktBildSortierenAction(f.id, next.map(b => b.id)),
      () => setBilder(next), "Порядок фото сохранён");
  };

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || actionLock.current) return;
    actionLock.current = true;
    setPendingAction("upload");
    setFlash(null);
    let ok = 0;
    let fail = 0;
    const errors: string[] = [];
    // Sequential uploads preserve the server's first-image/main-image behavior.
    for (let index = 0; index < files.length; index++) {
      setUploadProg({ done: index, total: files.length });
      const data = new FormData();
      data.set("produktId", f.id);
      data.set("file", files[index]);
      try {
        const result = await produktBildUploadAction(data);
        if (result.ok) {
          ok++;
          if (result.bild) {
            const image = result.bild;
            setImageState(previous => ({ source: bilderInit, items: [
              ...(previous.source === bilderInit ? previous.items : bilderInit).filter(b => b.id !== image.id),
              { id: image.id, url: image.url_thumb ?? image.url, urlFull: image.url, ist_hauptbild: image.ist_hauptbild },
            ] }));
          }
          if (result.warning) { errors.push(result.warning); setChannelState('idle'); }
        } else { fail++; errors.push(`${files[index].name}: ${result.error}`); }
      } catch { fail++; errors.push(`${files[index].name}: не удалось загрузить. Проверьте соединение и размер файла (до20МБ).`); }
    }
    setUploadProg(null);
    actionLock.current = false;
    setPendingAction(null);
    if (fail > 0 || errors.length) setFlash({ t: "err", m: `${ok} добавлено, ${fail} с ошибкой. ${errors.join(' · ')}` });
    else setFlash({ t: "ok", m: ok === 1 ? "Фото добавлено" : `${ok} фото добавлено` });
    if (ok > 0) { haptic("success"); router.refresh(); }
  };

  return (
    <div className={`space-y-2.5 ${flash ? "pb-64" : "pb-48"}`} style={{ color: "var(--tg-app-text)" }}>
      <header className="tg-editor-card flex min-h-11 items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg" style={{ background: "color-mix(in srgb, var(--color-coral) 12%, transparent)", color: "var(--tg-admin-accent-text)" }}><PencilLine className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold" style={{ color: "var(--tg-app-text)" }}>Редактор товара</h1>
            {f.artikel_code && <p className="truncate text-[10px] leading-tight" style={{ color: "var(--tg-app-label)" }}>Артикул: {f.artikel_code}</p>}
          </div>
        </div>
        <span className="tg-editor-chip shrink-0 px-2.5 py-1.5 text-[11px] font-medium">{storefrontVisible ? "Опубликован" : storefrontTeaser ? "Тизер" : f.aktiv ? "Скрыт с витрины" : "Черновик"}</span>
      </header>

      <Section title="Готовность к публикации">
        {intake.pending > 0 && <button type="button" onClick={() => router.refresh()} className="min-h-11 underline">Обновить фотографии</button>}
        <ul className="grid grid-cols-4 gap-1" aria-label="Условия публикации">
          {publicationChecks.map(item => {
            const ready = !fehlt.includes(item.missing);
            return <li key={item.label} aria-label={`${item.label}: ${ready ? "Готово" : item.missing}`}
              className="flex min-w-0 items-center justify-center gap-0.5 rounded-md px-0 py-1.5 text-[10px] leading-none min-[360px]:gap-1 min-[360px]:px-1 min-[360px]:text-[11px]"
              style={{
                color: ready ? "var(--tg-app-success, #52663f)" : "var(--tg-app-label)",
                background: ready ? "color-mix(in srgb, var(--tg-app-success, #52663f) 14%, var(--tg-app-surface))" : "var(--tg-app-control)",
                boxShadow: ready ? "inset 0 0 0 1px color-mix(in srgb, var(--tg-app-success, #52663f) 30%, transparent), 0 0 6px color-mix(in srgb, var(--tg-app-success, #52663f) 10%, transparent)" : "none",
              }}>
              {ready ? <Check aria-hidden="true" className="h-3 w-3 shrink-0" /> : <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border border-current" />}
              <span className="min-w-0 truncate">{item.label}</span>
            </li>;
          })}
        </ul>
        {intake.pending > 0 && <p className="text-xs" style={{ color: "var(--tg-app-label)" }}>Обрабатываются фото: {intake.pending}</p>}
        {!fehlt.length && <p className="text-xs">{storefrontVisible ? "Товар виден на витрине" : storefrontTeaser ? "Товар доступен в режиме тизера" : "Всё готово — можно публиковать"}</p>}
        {storefrontExposed && <Link href={`/tg/produkt/${produkt.slug}`} target="_blank" className="inline-flex min-h-11 items-center gap-2 text-sm underline"><ExternalLink aria-hidden="true" className="h-4 w-4" />Открыть на витрине</Link>}
      </Section>

      {reviewing && <Section title="Проверка перед публикацией">
        {intake.failed > 0 && <p>{intake.failed} фото не обработано. Будут опубликованы только сохранённые фото.</p>}
        {bilder[0] && /* eslint-disable-next-line @next/next/no-img-element */
          <img src={(bilder.find(b => b.ist_hauptbild) ?? bilder[0]).url} alt="Предпросмотр товара" className="max-h-64 w-full rounded-xl object-contain" />}
        <p className="font-semibold">{f.name}</p>
        <p>{formatPreis(f.preis, f.waehrung)} · Остаток: {f.lagerbestand}</p>
        <p>Категория: {kategorien.find(k => k.id === f.kategorie_id)?.name} · Фото: {bilder.length}</p>
        <p>{f.kurzbeschreibung}</p>
        <p className="whitespace-pre-wrap">{f.beschreibung}</p>
        <p>Публикация откроет товар в каталоге и отправит его в канал.</p>
        <button type="button" disabled={pending} onClick={() => void persist("publish")} className={`tg-editor-control ${actionButton}`}>Подтвердить публикацию</button>
        <button type="button" onClick={() => setReviewSnapshot(null)} className="min-h-11 underline">Вернуться к редактированию</button>
      </Section>}

      {storefrontVisible && <Section title="После публикации">
        <p>На витрине: опубликован. Канал: {channelState === "sent" ? "отправлено" : channelState === "sending" ? "отправка…" : "отправка из редактора не подтверждена"}.</p>
        {dirty && <p>Сохраните изменения перед отправкой в канал.</p>}
        <button type="button" disabled={pending || dirty || channelState !== "idle"} onClick={() => void shareInChannel()} className={`tg-editor-control ${actionButton}`}>Отправить в канал</button>
        <Link href="/tg/admin/produkte/neu" onClick={confirmInstagramNavigation} className="inline-flex min-h-11 items-center underline">Следующий товар</Link>
      </Section>}

      <Section title="Фотографии">
        <button type="button" disabled={pending} onClick={() => fileRef.current?.click()}
          className="tg-editor-control flex min-h-14 w-full items-center justify-center gap-3 border-dashed px-3 py-2 text-sm disabled:opacity-40">
          {pendingAction === "upload" ? <Loader2 aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin" /> : <Plus aria-hidden="true" className="h-5 w-5 shrink-0" />}
          <span className="min-w-0 text-left">
            <span className="block text-sm font-medium">{pendingAction === "upload" ? `Загрузка ${uploadProg ? `${uploadProg.done + 1}/${uploadProg.total}` : "…"}` : "Добавить фотографии"}</span>
            <span className="block text-[11px]" style={{ color: "var(--tg-app-label)" }}>{bilder.length ? `${bilder.length} фото · Можно добавить ещё` : "Можно выбрать несколько фото"}</span>
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label="Загрузить фотографии" onChange={onFile} />
      </Section>

      <Section title="Основное">
        <Field label="Название" value={f.name} onChange={value => upd("name", value)} placeholder="Например, серебряная брошь" />
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Цена ${f.waehrung}`} type="number" decimal value={f.preis > 0 ? String(f.preis) : ""} onChange={value => upd("preis", Number(value || "0"))} />
          <Field label="Остаток" type="number" value={String(f.lagerbestand)} onChange={value => upd("lagerbestand", parseInt(value || "0", 10))} />
        </div>
        <CategoryPicker categories={kategorien} value={f.kategorie_id} onPick={id => upd("kategorie_id", id)} />
        <ChipGroup label="Валюта" options={CURRENCIES} value={f.waehrung} onPick={value => upd("waehrung", value as ProduktEditorData["waehrung"])} />
        <ChipGroup label="Состояние" options={ZUSTAND_OPT} value={f.zustand} onPick={value => upd("zustand", value as ProduktEditorData["zustand"])} />
      </Section>

      {bilder.length > 0 && <Section title={"Галерея"}>
        {bilder.length > 0 && <div className="grid grid-cols-2 gap-3">
          {bilder.map((bild, index) => <div key={bild.id} className="tg-editor-card overflow-hidden">
            <div className="relative aspect-square">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bild.url} alt={`Фото ${index + 1}`} className="h-full w-full object-cover" />
              {bild.ist_hauptbild && <span className="absolute bottom-2 left-2 rounded-full px-2 py-1 text-sm font-medium" style={{ background: "var(--color-coral)", color: "var(--tg-app-on-accent)" }}>Главное</span>}
            </div>
            <div className="grid grid-cols-2 gap-1 p-2">
              <button type="button" aria-label={`Сделать фото ${index + 1} главным`} aria-pressed={bild.ist_hauptbild} disabled={pending || bild.ist_hauptbild} onClick={() => setMain(bild)} className={iconButton}><Star aria-hidden="true" className="h-4 w-4" /></button>
              <button type="button" aria-label={`Удалить фото ${index + 1}`} disabled={pending} onClick={() => delBild(bild.id)} className={iconButton}><Trash2 aria-hidden="true" className="h-4 w-4" /></button>
              {bilder.length > 1 && <>
                <button type="button" aria-label={`Переместить фото ${index + 1} влево`} disabled={pending || index === 0} onClick={() => moveBild(index, -1)} className={iconButton}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
                <button type="button" aria-label={`Переместить фото ${index + 1} вправо`} disabled={pending || index === bilder.length - 1} onClick={() => moveBild(index, 1)} className={iconButton}><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
              </>}
            </div>
          </div>)}
        </div>}
      </Section>}

      <details open={detailsOpen} onToggle={event => setDetailsOpen(event.currentTarget.open)} className="tg-editor-card tg-editor-details group">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="tg-editor-detail-icon"><SlidersHorizontal aria-hidden="true" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Дополнительные сведения</span><span className="mt-0.5 block text-xs" style={{ color: 'var(--tg-app-label)' }}>Описание, история и настройки показа</span></span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-4 pb-4">
        <DetailGroup title="Описание" icon={FileText} hint="Расскажите, что делает этот предмет особенным.">
          <label className="block"><Label>Краткое описание</Label>
            <textarea value={f.kurzbeschreibung ?? ""} rows={2} onChange={event => upd("kurzbeschreibung", event.target.value)} placeholder="Главная особенность в одном-двух предложениях" className="tg-editor-control min-h-20 resize-y px-3 py-3" style={{ fontSize: 16 }} />
          </label>
          <label className="block">
            <Label>Полное описание</Label>
            <textarea value={f.beschreibung ?? ""} rows={4} onChange={event => upd("beschreibung", event.target.value)} className="tg-editor-control min-h-28 resize-y px-3 py-3" style={{ fontSize: 16 }} />
          </label>
        </DetailGroup>
        <DetailGroup title="История и особенности" icon={Gem} hint="Происхождение предмета и его характеристики.">
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Эпоха" value={f.era ?? ""} onChange={value => upd("era", value)} placeholder="Например, 1920-е" />
            <Field label="Происхождение" value={f.herkunft ?? ""} onChange={value => upd("herkunft", value)} placeholder="Например, Франция" />
          </div>
          <ChipGroup label="Выбрать эпоху" options={ERA_PRESETS.map(era => ({ v: era, l: era }))} value={f.era ?? ""} onPick={value => upd("era", value === f.era ? "" : value)} />
          <Field label="Материал" value={f.material ?? ""} onChange={value => upd("material", value)} placeholder="Серебро, фарфор, латунь…" />
        </DetailGroup>
        <DetailGroup title="Наличие и показ" icon={MapPin} hint="Где находится предмет и как он представлен в каталоге.">
          <label className="block"><Label>Где находится товар</Label>
            <select aria-label="Где находится товар" value={f.versandstandort ?? "unknown"} onChange={e => upd("versandstandort", e.target.value as "unknown" | "almaty" | "austria")} className="tg-editor-control mt-1 min-h-11 w-full rounded-lg border px-3 py-2">
              <option value="unknown">Нужно уточнить</option><option value="almaty">Алматы</option><option value="austria">Австрия</option>
            </select>
            <span className="mt-2 block text-xs leading-relaxed" style={{ color: 'var(--tg-app-label)' }}>Текущее местонахождение для покупателя. Происхождение и остаток товара не меняются.</span>
          </label>
          <Field label={`Старая цена ${f.waehrung}`} type="number" decimal value={f.originalpreis != null ? String(f.originalpreis) : ""} onChange={value => upd("originalpreis", value ? Number(value) : null)} />
          <Field label="Теги (через запятую)" value={tagsInput} onChange={value => {
            setTagsInput(value);
            upd("tags", value.split(",").map(tag => tag.trim()).filter(Boolean));
          }} />
          <Link href={`/tg/admin/produkte/${f.id}/instagram`} onClick={confirmInstagramNavigation} className="tg-editor-control flex min-h-12 items-center justify-between gap-3 px-3 py-3 text-sm font-medium">
            <span>Instagram-посты</span>
            <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
          <label className="tg-editor-control flex min-h-12 items-center justify-between gap-3 p-3 text-sm">
            <span><span className="block font-medium">Рекомендуемый товар</span><span className="mt-1 block text-xs" style={{ color: 'var(--tg-app-label)' }}>Добавить в подборку галереи</span></span>
            <input type="checkbox" aria-label="Рекомендуемый товар" checked={f.featured} onChange={event => upd("featured", event.target.checked)} className="h-5 w-5 shrink-0" style={{ accentColor: "var(--color-coral)" }} />
          </label>
        </DetailGroup>
        </div>
      </details>

      <Section title="Убрать товар">
        <p className="text-sm" style={{ color: 'var(--tg-app-label)' }}>«Скрыть» убирает товар с витрины и сохраняет карточку. «Удалить» удаляет её навсегда.</p>
        <p className="text-sm" style={{ color: 'var(--tg-app-label)' }}>Товары с заказами, резервом, VIP-предложениями или публикациями в канале защищены от удаления.</p>
        <button type="button" disabled={pending || channelState === 'sending'} onClick={() => void removeProduct()}
          className="tg-editor-control flex min-h-12 w-full items-center justify-center gap-2 px-4 py-3 text-base font-semibold disabled:opacity-40" style={{ color: 'var(--tg-admin-accent-text)' }}>
          {pendingAction === 'delete' ? <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> : <Trash2 aria-hidden="true" className="h-5 w-5" />}
          {pendingAction === 'delete' ? 'Удаляем…' : 'Удалить товар'}
        </button>
      </Section>

      <div className="tg-editor-action-dock fixed inset-x-0 bottom-0 z-30 px-3 pt-1.5" style={{ paddingBottom: "calc(8px + env(safe-area-inset-bottom, 0px))" }}>
        <div className="mx-auto max-w-xl space-y-1.5">
          <div className="flex min-h-8 items-center justify-between gap-2">
            <p className="min-w-0 text-[11px] leading-tight" style={{ color: "var(--tg-app-label)" }}>{dirty ? "Есть несохранённые изменения" : "Все изменения сохранены"}</p>
            {!storefrontExposed && <Link href="/tg/admin/produkte?status=entwurf" onClick={confirmInstagramNavigation} className="inline-flex min-h-8 shrink-0 items-center text-[11px] underline" aria-label="Продолжить позже — к черновикам">К черновикам</Link>}
          </div>
          {flash && <p role={flash.t === "err" ? "alert" : "status"} aria-live={flash.t === "err" ? "assertive" : "polite"} aria-atomic="true"
            className={`tg-editor-feedback max-h-16 overflow-y-auto break-words px-2 py-1.5 text-xs tg-editor-feedback--${flash.t === "err" ? "error" : "success"}`}>{flash.m}</p>}
          {!storefrontExposed && fehlt.length > 0 && <p id={blockersId} className="sr-only">{fehlt.join(" · ")}</p>}
          <div className="grid grid-cols-2 gap-1.5 sm:flex">
            {!storefrontExposed && <button type="button" disabled={pending} onClick={() => { setReviewSnapshot(currentSnapshot); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={`tg-editor-control ${actionButton}`}>Предпросмотр</button>}
            <button type="button" disabled={pending} onClick={() => void persist("save")} className={`tg-editor-control ${actionButton}`}>
              {pendingAction === "save" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Check aria-hidden="true" className="h-4 w-4" />}{pendingAction === "save" ? "Сохранение…" : "Сохранить"}
            </button>
            <button type="button" disabled={pending || (!storefrontExposed && fehlt.length > 0)} aria-describedby={!storefrontExposed && fehlt.length ? blockersId : undefined}
              onClick={() => void persist(storefrontExposed ? "hide" : "publish")} className={`${actionButton} col-span-2`}
              style={{ background: storefrontExposed ? "var(--tg-app-control)" : "var(--color-coral)", color: storefrontExposed ? "var(--tg-app-text)" : "var(--tg-app-on-accent)", border: "1px solid var(--tg-app-border)" }}>
              {pendingAction === "publish" || pendingAction === "hide" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : storefrontExposed ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
              {pendingAction === "publish" ? "Публикация…" : pendingAction === "hide" ? "Скрываем…" : storefrontExposed ? "Скрыть" : "Опубликовать"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="tg-editor-label" style={{ fontSize: 14, letterSpacing: "normal" }}>{children}</span>;
}
function DetailGroup({ title, icon: Icon, hint, children }: { title: string; icon: LucideIcon; hint: string; children: React.ReactNode }) {
  return <fieldset className="tg-editor-detail-group min-w-0">
    <legend className="flex items-center gap-2 text-sm font-semibold"><Icon aria-hidden="true" className="h-4 w-4" />{title}</legend>
    <p className="mb-3 text-xs leading-relaxed" style={{ color: 'var(--tg-app-label)' }}>{hint}</p>
    <div className="space-y-3">{children}</div>
  </fieldset>;
}
function CategoryPicker({ categories, value, onPick }: {
  categories: { id: number; name: string }[]; value: number | null; onPick: (id: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLFieldSetElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const selectedName = categories.find(category => category.id === value)?.name ?? "Выберите категорию";
  useEffect(() => {
    if (!open) return;
    menu.current?.scrollIntoView?.({ block: "nearest" });
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  const pick = (id: number | null) => {
    onPick(id);
    setOpen(false);
    trigger.current?.focus();
  };
  return <fieldset ref={root} className="min-w-0" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <legend className="mb-1"><Label>Категория</Label></legend>
    <button ref={trigger} type="button" aria-label={`Категория: ${selectedName}`} aria-expanded={open} aria-controls={menuId}
      onClick={() => setOpen(previous => !previous)}
      className="tg-editor-control flex min-h-12 w-full items-center justify-between gap-3 px-3 py-3 text-left" style={{ fontSize: 16 }}>
      <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{selectedName}</span>
      <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div ref={menu} id={menuId} role="group" aria-label="Выбор категории" className="tg-editor-card mt-1 max-h-64 overflow-y-auto overscroll-contain p-1"
      style={{ scrollMarginBottom: "calc(12rem + env(safe-area-inset-bottom, 0px))" }}>
      {[{ id: null, name: "Без категории" }, ...categories].map(category => <button key={category.id ?? "none"}
        type="button" aria-pressed={category.id === value} onClick={() => pick(category.id)}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-base"
        style={{ color: "var(--tg-app-text)", background: category.id === value ? "var(--tg-app-control)" : "transparent" }}>
        <span className="min-w-0 flex-1 whitespace-normal [overflow-wrap:anywhere]">{category.name}</span>
        {category.id === value && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
      </button>)}
    </div>}
  </fieldset>;
}
function ChipGroup({ label, options, value, onPick }: {
  label: string; options: { v: string; l: string }[]; value: string; onPick: (value: string) => void;
}) {
  return <fieldset>
    <legend className="mb-1"><Label>{label}</Label></legend>
    <div className="flex flex-wrap gap-2">{options.map(option => <button key={option.v} type="button" aria-pressed={value === option.v} onClick={() => onPick(option.v)}
      className="tg-editor-chip min-h-11 px-3 py-2 text-sm font-medium" style={{ touchAction: "manipulation" }}>{option.l}</button>)}</div>
  </fieldset>;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className="tg-editor-card space-y-2 p-3"><h2 id={id} className="text-sm font-semibold" style={{ color: "var(--tg-app-text)" }}>{title}</h2>{children}</section>;
}
function Field({ label, value, onChange, type = "text", placeholder, decimal = false }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string; decimal?: boolean;
}) {
  return <label className="block min-w-0"><Label>{label}</Label>
    <input type={type} inputMode={type === "number" ? decimal ? "decimal" : "numeric" : undefined} step={type === "number" ? decimal ? "0.01" : "1" : undefined} min={type === "number" ? 0 : undefined}
      value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)}
      className="tg-editor-control min-h-12 px-3 py-3" style={{ fontSize: 16 }} />
  </label>;
}
