"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Loader2, Eye, EyeOff, Pencil, Clock, Megaphone, Package, Trash2 } from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { produktSchnellEditAction, produktReservierungTgAction, produktInKanalTgAction } from "../actions";
import { haptic } from "../../fx";
import { produktEntfernenAction } from "./delete-action";
import type { ProductRemovalResolution } from "@/lib/telegram/product-delete";
import { produktArchivierenAction } from './archive-action';
import { loadProductChannelRecoveryAction, recoverProductChannelAction } from './channel-recovery-action';
import type { ChannelRecoveryPost } from '@/lib/telegram/product-channel-recovery';
import { ChannelRecoveryPanel } from './channel-recovery-panel';

import { ProductQuickEdit } from './quick-edit';

interface Props {
  id:           string;
  name:         string;
  artikelCode:  string | null;
  preis:        number;
  waehrung:     string | null | undefined;
  aktiv:        boolean;
  lagerbestand: number;
  bildUrl:      string | null;
  verkauft:     boolean;
  reserviert:   boolean;
  archiv?: boolean;
  b2cMode?: string;
  location?: string | null;
}

/* Eine Produkt-Zeile mit aufklappbaren Quick-Actions: Preis setzen, Publish/Hide. */
export function ProduktRow(p: Props) {
  const router = useRouter();
  const [open, setOpen]       = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const [transitionPending, start] = useTransition();
  const [quickBusy, setQuickBusy] = useState(false);
  const pending = transitionPending || quickBusy;
  const [flash, setFlash]     = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [removalResolution, setRemovalResolution] = useState<ProductRemovalResolution | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [recoveryPosts, setRecoveryPosts] = useState<ChannelRecoveryPost[] | null>(null);
  const [removalNotice, setRemovalNotice] = useState<string | null>(null);
  const deleteLock = useRef(false);
  const waehrung = normalizeCurrency(p.waehrung);

  const ohnePreis = p.preis <= 1;

  const loadRecovery = async () => {
    const result = await loadProductChannelRecoveryAction(p.id);
    if (result.ok) setRecoveryPosts(result.posts.length ? result.posts : null);
    else setDeleteError(result.error);
  };

  const run = (opts: Parameters<typeof produktSchnellEditAction>[0]) => {
    if (pending || deleteLock.current) return;
    setDeleteError(null);
    setRemovalResolution(null);
    setActionMessage(null);
    setRecoveryPosts(null);
    start(async () => {
      try {
        const r = await produktSchnellEditAction(opts);
        if (r.ok) {
          if (opts.hide) setActionMessage('Скрыто с витрины. Покупатели не видят товар; карточка сохранена в административном списке.');
          haptic(r.warning ? "error" : "success"); setFlash(r.warning ?? "✓"); setTimeout(() => setFlash(null), r.warning ? 7000 : 1500); router.refresh();
        } else { haptic("error"); setFlash(r.error); }
      } catch { haptic("error"); setFlash('Не удалось сохранить изменение. Проверьте связь и повторите.'); }
    });
  };

  const runReserve = (reservieren: boolean) => {
    if (pending || deleteLock.current) return;
    setDeleteError(null);
    setRemovalResolution(null);
    setRecoveryPosts(null);
    start(async () => {
      const r = await produktReservierungTgAction(p.id, reservieren);
      if (r.ok) { haptic("success"); setFlash("✓"); setTimeout(() => setFlash(null), 1500); router.refresh(); }
      else { haptic("error"); setFlash(r.error); setTimeout(() => setFlash(null), 2500); }
    });
  };

  const runBroadcast = () => {
    if (pending || deleteLock.current) return;
    setDeleteError(null);
    setRemovalResolution(null);
    setRecoveryPosts(null);
    start(async () => {
      try {
        const r = await produktInKanalTgAction(p.id);
        if (r.ok) { haptic("success"); setFlash("✓"); setTimeout(() => setFlash(null), 2000); }
        else { haptic("error"); setDeleteError(r.error); await loadRecovery(); }
      } catch { setDeleteError('Не удалось подтвердить отправку. Обновите страницу и проверьте канал.'); }
    });
  };

  const removeProduct = () => {
    if (pending || deleteLock.current || !window.confirm(`Удалить «${p.name}» навсегда?\n\nКарточка и её фотографии исчезнут из каталога. Восстановить товар нельзя. Публикации в канале управляются отдельно.`)) return;
    deleteLock.current = true;
    setDeleting(true);
    setFlash(null);
    setDeleteError(null);
    setRemovalResolution(null);
    setActionMessage(null);
    setRecoveryPosts(null);
    start(async () => {
      try {
        const result = await produktEntfernenAction({ id: p.id, name: p.name, confirmed: true });
        if (!result.ok) {
          haptic("error");
          setDeleteError(result.error ?? "Не удалось удалить товар. Попробуйте ещё раз.");
          if ('resolution' in result && result.resolution) {
            setRemovalResolution(result.resolution);
            if (result.resolution.kind === 'channel') await loadRecovery();
          }
          return;
        }
        haptic("success");
        setDeleted(true);
        router.refresh();
      } catch {
        haptic("error");
        setDeleteError("Не удалось удалить товар. Попробуйте ещё раз.");
      } finally {
        deleteLock.current = false;
        setDeleting(false);
      }
    });
  };

  const archiveProduct = () => {
    const operation = p.archiv ? 'restore' : 'archive';
    if (pending || deleteLock.current || !window.confirm(p.archiv
      ? `Вернуть «${p.name}» из архива в рабочий список? Товар останется скрытым от покупателей.`
      : `Убрать «${p.name}» из рабочего списка и витрины в архив? Заказы и их история сохранятся. Товар можно будет вернуть из раздела «Архив».`)) return;
    deleteLock.current = true;
    setDeleteError(null); setFlash(null); setRecoveryPosts(null); setRemovalResolution(null); setActionMessage(null);
    start(async () => {
      try {
        const result = await produktArchivierenAction({ id:p.id,name:p.name,operation,confirmed:true });
        if (!result.ok) { setDeleteError(result.error ?? 'Не удалось изменить архив.'); haptic('error'); return; }
        haptic(result.warning ? 'error' : 'success');
        setDeleted(true);
        if (result.warning) setRemovalNotice(`Товар убран в архив. История заказов сохранена. ${result.warning}`);
        else router.refresh();
      } catch { setDeleteError('Не удалось изменить архив. Проверьте связь и повторите.'); }
      finally { deleteLock.current = false; }
    });
  };

  const recoverChannel = (intent: 'delete' | 'publish') => {
    if (pending || deleteLock.current || !recoveryPosts?.length || !window.confirm(`Подтверждаете, что старый пост «${p.name}» и все его фотографии удалены из Telegram?\n\n${intent === 'delete' ? 'Карточка товара будет удалена навсегда.' : 'Будет создан один новый пост с текущими данными и фотографиями товара.'}`)) return;
    deleteLock.current = true;
    const postIds = recoveryPosts.map(post => post.id);
    setDeleteError(null); setFlash(null); setActionMessage(null);
    start(async () => {
      try {
        const result = await recoverProductChannelAction({ id:p.id,name:p.name,postIds,confirmedDeleted:true,intent });
        if (!result.ok) {
          setDeleteError(result.error);
          if ('resolution' in result && result.resolution) setRemovalResolution(result.resolution);
          await loadRecovery();
          haptic('error'); return;
        }
        setRecoveryPosts(null); setRemovalResolution(null);
        haptic('success');
        if (intent === 'delete') setDeleted(true);
        else setActionMessage(result.message ?? 'Опубликовано заново.');
        router.refresh();
      } catch { setRecoveryPosts(null); setDeleteError('Результат не подтверждён. Обновите страницу и проверьте канал перед повтором.'); }
      finally { deleteLock.current = false; }
    });
  };

  if (deleted) return removalNotice ? <aside role="alert" className="tg-product-card space-y-3 p-4"><p>{removalNotice}</p><Link href="/tg/admin/produkte?status=archiv" className="tg-editor-chip flex min-h-11 items-center px-3">Открыть архив</Link><button type="button" className="tg-editor-chip min-h-11 px-3" onClick={() => { setRemovalNotice(null); router.refresh(); }}>Понятно</button></aside> : null;

  return (
    <div className="tg-product-card overflow-hidden">
      <button
        type="button"
        disabled={pending}
        onClick={() => { setEverOpened(true); setOpen(o => !o); }}
        className="flex min-h-[80px] w-full items-center gap-3 p-3 text-left"
        style={{ touchAction: "manipulation" }}
        aria-expanded={open}
      >
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ background: "var(--tg-app-control)", color: "var(--tg-app-label)" }}>
          {p.bildUrl && /* eslint-disable-next-line @next/next/no-img-element */
            <img src={p.bildUrl} alt="" className="w-full h-full object-cover" />}
          {!p.bildUrl && <Package className="h-5 w-5" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <p
            className="truncate"
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: 16,
              fontWeight: 600,
              lineHeight: 1.25,
              color: "var(--tg-app-text)",
            }}
          >
            {p.name}
          </p>
          <p className="mt-1 truncate" style={{ fontSize: 13, lineHeight: 1.35, color: "var(--tg-app-label)" }}>
            <span className="font-mono">{p.artikelCode ?? "—"}</span>
            {" · "}
            {ohnePreis ? <span style={{ color: "var(--tg-app-error)" }}>без цены</span> : formatPreis(p.preis, waehrung)}
            {" · "}ост. {p.lagerbestand}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.archiv ? <span className="tg-product-status tg-product-status--draft">В архиве</span> : p.verkauft
              ? <span className="tg-product-status tg-product-status--sold">Продан</span>
              : p.aktiv
                ? <span className="tg-product-status tg-product-status--active">Активен</span>
                : <span className="tg-product-status tg-product-status--draft">Черновик</span>}
            {p.reserviert && !p.verkauft && (
              <span className="tg-product-status tg-product-status--reserved">Бронь</span>
            )}
          </div>
        </div>
      </button>

      {everOpened && (
        <div hidden={!open} className="space-y-3 border-t px-3 pb-3 pt-3" style={{ borderColor: "var(--tg-app-border)" }}>
          {!p.archiv && <>
          <ProductQuickEdit id={p.id} name={p.name} preis={p.preis} location={p.location} currency={waehrung}
            disabled={transitionPending} onBusyChange={busy => { deleteLock.current = busy; setQuickBusy(busy); }} />
          {/* Publish / Hide */}
          <div className="flex gap-2">
            {!p.aktiv ? (
              <Link
                href={`/tg/admin/produkte/${p.id}`}
                className="min-h-11 flex-1 rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold"
                style={{ background: "var(--color-coral)", color: "var(--tg-app-on-accent)" }}
              >
                <Eye className="w-3.5 h-3.5" /> Проверить и опубликовать
              </Link>
            ) : null}
              <button
                type="button"
                disabled={pending}
                onClick={() => run({ produktId: p.id, hide: true })}
                className="tg-editor-chip min-h-11 flex-1 rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold"
              >
                <EyeOff className="w-3.5 h-3.5" /> Скрыть
              </button>
          </div>
          {/* Reservierung (nur wenn nicht verkauft) */}
          {!p.verkauft && (
            p.reserviert ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => runReserve(false)}
                className="tg-editor-chip min-h-11 w-full rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold"
              >
                <Clock className="w-3.5 h-3.5" /> Снять резерв
              </button>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => runReserve(true)}
                className="tg-editor-chip min-h-11 w-full rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold disabled:opacity-40"
              >
                <Clock className="w-3.5 h-3.5" /> Зарезервировать 48ч
              </button>
            )
          )}

          {/* New-Arrivals-Broadcast in den Kanal — nur wenn aktiv & nicht verkauft */}
          {p.aktiv && !p.verkauft && (
            <button
              type="button"
              disabled={pending}
              onClick={runBroadcast}
              className="tg-editor-chip min-h-11 w-full rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold disabled:opacity-40"
            >
              <Megaphone className="w-3.5 h-3.5" /> В канал (новинка)
            </button>
          )}
          </>}

          {/* Voll-Editor öffnen */}
          <Link
            href={`/tg/admin/produkte/${p.id}`}
            className="tg-editor-chip min-h-11 rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold"
          >
            <Pencil className="w-3.5 h-3.5" /> Полный редактор (фото, поля)
          </Link>
          <button
            type="button"
            disabled={pending}
            onClick={removeProduct}
            className="tg-editor-chip min-h-11 w-full rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold disabled:opacity-40"
            style={{ color: "var(--tg-app-error)" }}
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
            {deleting ? "Удаляем…" : "Удалить товар"}
          </button>
          <button type="button" disabled={pending} onClick={archiveProduct} className="tg-editor-chip flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-40">
            {p.archiv ? 'Вернуть из архива' : 'Убрать в архив'}
          </button>
          {ohnePreis && !p.aktiv && (
            <p className="text-sm" style={{ color: "var(--tg-app-error)" }}>
              Укажите цену, чтобы опубликовать.
            </p>
          )}
          {flash && (
            <p role={flash === "✓" ? "status" : "alert"} className="flex items-center gap-1 text-sm" style={{ color: flash === "✓" ? "var(--tg-app-success)" : "var(--tg-app-error)" }}>
              {flash === "✓" ? <><Check className="w-3 h-3" /> Сохранено</> : flash}
            </p>
          )}
          {deleteError && <p role="alert" className="text-sm" style={{ color: "var(--tg-app-error)" }}>{deleteError}</p>}
          {actionMessage && <p role="status" className="text-sm" style={{ color: "var(--tg-app-success)" }}>{actionMessage}</p>}
          {removalResolution?.orders?.map(order => <Link key={order.id} href={`/tg/admin/orders?order=${order.id}`} className="tg-editor-chip flex min-h-11 items-center px-4 py-2 text-sm">
            Заказ №{order.order_number} — открыть и проверить
          </Link>)}
          {removalResolution?.kind === 'reservation' && <Link href="/tg/admin/reservierungen" className="tg-editor-chip flex min-h-11 items-center px-4 py-2 text-sm">Открыть резервы</Link>}
          {removalResolution?.kind === 'vip' && <Link href="/tg/admin/vip" className="tg-editor-chip flex min-h-11 items-center px-4 py-2 text-sm">Открыть VIP-предложения</Link>}
          {removalResolution?.kind === 'import' && <Link href="/tg/admin/kanal" className="tg-editor-chip flex min-h-11 items-center px-4 py-2 text-sm">Проверить источник в разделе «Канал»</Link>}
          {recoveryPosts && <ChannelRecoveryPanel posts={recoveryPosts} canPublish={p.aktiv && !p.verkauft && !p.archiv && (p.b2cMode ?? 'visible') === 'visible'} disabled={pending} onRecover={recoverChannel} />}
        </div>
      )}
    </div>
  );
}

function normalizeCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
