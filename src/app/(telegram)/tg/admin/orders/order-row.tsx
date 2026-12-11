"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CreditCard, Truck, Handshake } from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { orderBezahltTgAction, orderVersendenTgAction, orderAnzahlungErhaltenTgAction, orderShippingRetryTgAction } from "../actions";
import type { ShipmentCarrier, ShippingAdminInfo } from '@/lib/shipping/types';
import { ShippingAdminStatus } from '@/components/bestellungen/shipping-admin-status';
import { shippingTrackingUrlOverride } from '@/lib/shipping/presentation';
import { haptic } from "../../fx";

interface Props {
  id:            string;
  orderNumber:   number;
  status:        "pending" | "paid" | "fulfilled" | "completed";
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippingInfo?: ShippingAdminInfo;
  totalCents:    number;
  kunde:         string;
  statusLabel:   string;
  statusColor:   string;
  paymentMethod?:  string | null;
  paymentStatus?:  string | null;
  anzahlungCents?: number | null;
  waehrung?:        string | null;
}

const PAY_STATUS_LABEL: Record<string, string> = {
  unpaid:  "Не оплачен",
  pending: "Ожидает оплаты",
  partial: "Предоплата внесена",
  paid:    "Оплачен полностью",
  refunded:"Возврат",
  failed:  "Ошибка оплаты",
};

/* Order-Zeile mit aufklappbaren Quick-Actions: als bezahlt markieren
 * (nur pending) + als versendet markieren mit optionalem Tracking. */
export function OrderRow(p: Props) {
  const router = useRouter();
  const [open, setOpen]   = useState(false);
  const [trk, setTrk]     = useState(p.trackingNumber ?? '');
  const [trkUrl, setTrkUrl] = useState(shippingTrackingUrlOverride(p.trackingNumber, p.trackingUrl, p.shippingInfo?.carrier));
  const [carrier, setCarrier] = useState<ShipmentCarrier>(p.shippingInfo?.carrier === 'other' ? 'other' : 'austrian_post');
  const [pending, start]  = useTransition();
  const [flash, setFlash] = useState<string | null>(null);
  const lock = useRef(false);   // Reentry-Sperre gegen Doppeltipp (pending wird erst verzögert true)
  const waehrung = orderCurrency(p.waehrung);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    if (lock.current) return;
    lock.current = true;
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) { haptic("success"); setFlash(r.message ?? 'Готово'); router.refresh(); }
        else { haptic("error"); setFlash(r.error ?? "Ошибка"); setTimeout(() => setFlash(null), 2500); }
      } finally {
        lock.current = false;
      }
    });
  };

  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)", borderLeft: `3px solid ${p.statusColor}` }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between gap-3 p-3 text-left"
        style={{ touchAction: "manipulation" }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="font-mono text-sm" style={{ color: "var(--tg-app-text)" }}>
              GDT-{p.orderNumber}
            </p>
            <span className="text-sm font-medium" style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}>
              {p.statusLabel}
            </span>
          </div>
          <p className="text-sm mt-0.5 truncate" style={{ fontFamily: "var(--font-sans)", fontStyle: "normal", color: "var(--tg-app-label)" }}>
            {p.kunde}
          </p>
        </div>
        <p className="font-mono tabular-nums text-sm shrink-0" style={{ color: "var(--tg-app-text)" }}>
          {formatPreis(p.totalCents / 100, waehrung)}
        </p>
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 space-y-2" style={{ borderTop: "1px dashed var(--tg-app-border)" }}>
          {/* Zahlungs-Status-Hinweis */}
          {p.paymentMethod && (
            <p className="text-sm font-medium pb-1"
              style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}>
              {p.paymentMethod === "vor_ort_anzahlung" ? "Самовывоз · предоплата" : null}
              {p.paymentStatus ? ` · ${PAY_STATUS_LABEL[p.paymentStatus] ?? p.paymentStatus}` : ""}
            </p>
          )}

          {/* Anzahlung-Lebenszyklus: Vorauszahlung bestätigen → bei Abholung Rest */}
          {p.paymentMethod === "vor_ort_anzahlung" ? (
            <>
              {(p.paymentStatus === "pending" || p.paymentStatus === "unpaid" || !p.paymentStatus) && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => orderAnzahlungErhaltenTgAction(p.id))}
                  className="w-full flex items-center justify-center gap-1.5 py-2 text-sm font-medium disabled:opacity-40"
                  style={{ letterSpacing: "normal", background: "rgba(232,112,58,0.12)", color: "var(--tg-app-error)", border: "1px solid rgba(232,112,58,0.45)" }}
                >
                  {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Handshake className="w-3.5 h-3.5" />}
                  Предоплата получена{p.anzahlungCents ? ` (${formatPreis(p.anzahlungCents / 100, waehrung)})` : ""}
                </button>
              )}
              {p.paymentStatus === "partial" && p.status === "pending" && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => orderBezahltTgAction(p.id))}
                  className="w-full flex items-center justify-center gap-1.5 py-2 text-sm font-medium disabled:opacity-40"
                  style={{ letterSpacing: "normal", background: "rgba(127,140,90,0.14)", color: "var(--tg-app-success)", border: "1px solid rgba(127,140,90,0.45)" }}
                >
                  {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CreditCard className="w-3.5 h-3.5" />}
                  Выдан · остаток получен
                </button>
              )}
            </>
          ) : (
            /* Andere Methoden: einfache Voll-Zahlung (nur pending) */
            p.status === "pending" && (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => orderBezahltTgAction(p.id))}
                className="w-full flex items-center justify-center gap-1.5 py-2 text-sm font-medium disabled:opacity-40"
                style={{ letterSpacing: "normal", background: "rgba(127,140,90,0.14)", color: "var(--tg-app-success)", border: "1px solid rgba(127,140,90,0.45)" }}
              >
                {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CreditCard className="w-3.5 h-3.5" />}
                Отметить оплаченным
              </button>
            )
          )}

          {/* Tracking + versenden */}
          <label className="block text-sm">Перевозчик
            <select value={carrier} onChange={e => setCarrier(e.target.value as ShipmentCarrier)} className="w-full field-input">
              <option value="austrian_post">Österreichische Post</option><option value="other">Другой перевозчик</option>
            </select>
          </label>
          <input
            type="text"
            value={trk}
            onChange={e => setTrk(e.target.value)}
            aria-label="Трек-номер"
            maxLength={100}
            placeholder="Трек-номер с почтовой квитанции"
            required
            className="w-full px-2 py-1.5 text-sm"
            style={{ background: "var(--color-bone)", border: "1px solid var(--tg-app-border)", color: "var(--tg-app-text)" }}
          />
          {trk.trim() && (
            <input
              type="url"
              aria-label="HTTPS-ссылка отслеживания"
              inputMode="url"
              value={trkUrl}
              onChange={e => setTrkUrl(e.target.value)}
              placeholder="Ссылка отслеживания (необязательно)"
              className="w-full px-2 py-1.5 text-sm"
              style={{ background: "var(--color-bone)", border: "1px solid var(--tg-app-border)", color: "var(--tg-app-text)" }}
            />
          )}
          <button
            type="button"
            disabled={pending || !trk.trim() || (carrier === 'other' && !trkUrl.trim())}
            onClick={() => run(() => orderVersendenTgAction(p.id, { nummer: trk, url: trkUrl, carrier }))}
            className="w-full flex items-center justify-center gap-1.5 py-2 text-sm font-medium disabled:opacity-40"
            style={{ letterSpacing: "normal", background: "var(--color-coral)", color: "var(--tg-app-on-accent)" }}
          >
            {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
            Сохранить отправку и уведомить клиента
          </button>
          <p className="text-xs">Для Österreichische Post ссылка создаётся автоматически. Для другого перевозчика нужна HTTPS-ссылка. Повторное сохранение без изменений не дублирует уведомление.</p>
          {p.shippingInfo && <ShippingAdminStatus info={p.shippingInfo} retry={eventId => orderShippingRetryTgAction(p.id, eventId)} />}

          {flash && (
            <p role="status" className="text-sm flex items-center gap-1" style={{ color: "var(--tg-app-text)" }}>
              {flash}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
