"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Info, Building2, Banknote, CreditCard, Cookie } from "lucide-react";
import { einstellungenSpeichernAction } from "./actions";
import type { SystemEinstellungen } from "@/types/affiliate";

interface Props {
  settings: SystemEinstellungen;
  stripeSdkInstalled: boolean;
  stripeEnvSet: boolean;
}

/* Helle App-Karte (Operator-Flächen, coral/ink/line). */
const cardStyle = {
  background:    "var(--color-app-surface)",
  border:        "1px solid var(--color-line)",
  borderRadius:  "var(--radius-app)",
} as const;
const dividerStyle = { borderBottom: "1px solid var(--color-line)" } as const;
const hintStyle    = { color: "var(--color-ink-soft)" } as const;
const h2Style      = { fontFamily: "var(--font-display)", fontSize: 18, color: "var(--color-ink)" } as const;

export function EinstellungenFormular({ settings, stripeSdkInstalled, stripeEnvSet }: Props) {
  const [state, formAction, isPending] = useActionState(einstellungenSpeichernAction, null);
  const [stripeOn, setStripeOn] = useState(settings.stripe_connect_enabled);

  return (
    <form action={formAction} className="space-y-5">
      {state?.ok && (
        <div className="flex items-center gap-3 p-4 text-sm font-sans"
             style={{ background: "rgba(122,156,122,0.14)", border: "1px solid var(--color-line)", color: "var(--color-ink)", borderRadius: "var(--radius-app)" }}>
          <CheckCircle2 className="w-4 h-4" style={{ color: "var(--color-coral)" }} /> Настройки сохранены.
        </div>
      )}
      {state?.fehler && (
        <div className="flex items-center gap-3 p-4 text-sm font-sans"
             style={{ background: "rgba(194,71,71,0.10)", border: "1px solid var(--color-vintage-burgundy)", color: "var(--color-vintage-burgundy)", borderRadius: "var(--radius-app)" }}>
          <AlertCircle className="w-4 h-4" /> {state.fehler}
        </div>
      )}

      {/* Firma */}
      <section id="company" className="scroll-mt-28 p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <Building2 className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>Данные компании</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Используются в юридической информации, политике конфиденциальности и во всех PDF/e-mail.
        </p>
        <Input tone="app" label="Название компании" name="firma_name" defaultValue={settings.firma_name} required />
        <div className="grid grid-cols-2 gap-4">
          <Input tone="app" label="Улица и номер" name="firma_strasse" defaultValue={settings.firma_strasse} />
          <Input tone="app" label="Страна (ISO)" name="firma_land" defaultValue={settings.firma_land} placeholder="KZ" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input tone="app" label="Индекс" name="firma_plz" defaultValue={settings.firma_plz} />
          <Input tone="app" label="Город"  name="firma_ort" defaultValue={settings.firma_ort} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input tone="app" label="E-mail"  name="firma_email"   type="email" defaultValue={settings.firma_email} />
          <Input tone="app" label="Телефон" name="firma_telefon" defaultValue={settings.firma_telefon} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input tone="app" label="Налоговый номер" name="firma_steuer_id" defaultValue={settings.firma_steuer_id} hint="Для счетов" />
          <Input tone="app" label="VAT ID" name="firma_ust_id" defaultValue={settings.firma_ust_id} hint="DE123456789" />
        </div>
        <Input tone="app" label="Торговый реестр" name="firma_handelsregister" defaultValue={settings.firma_handelsregister} placeholder="например, БИН / регистрационный номер" />
      </section>

      {/* SEPA */}
      <section id="payouts" className="scroll-mt-28 p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <Banknote className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>SEPA-выплаты</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Данные отправителя для SEPA XML-экспорта (pain.001.001.03). XML можно импортировать
          в банковскую программу для пакетных переводов.
        </p>
        <Input tone="app" label="Имя плательщика" name="sepa_absender_name" defaultValue={settings.sepa_absender_name} required />
        <Input tone="app" label="IBAN отправителя" name="sepa_absender_iban" defaultValue={settings.sepa_absender_iban} placeholder="KZ86 125K ZT50 0410 0100" />
        <div className="grid grid-cols-2 gap-4">
          <Input tone="app" label="BIC (опционально)" name="sepa_absender_bic" defaultValue={settings.sepa_absender_bic} placeholder="(для РК обычно не требуется)" />
          <Input tone="app" label="Creditor ID (опционально)" name="sepa_creditor_id" defaultValue={settings.sepa_creditor_id} placeholder="(для РК обычно не требуется)" />
        </div>
        {!settings.sepa_absender_iban && (
          <div className="flex items-start gap-2 p-3 text-xs font-sans"
               style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
            <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
            <p>SEPA-экспорт доступен только после указания IBAN отправителя.</p>
          </div>
        )}
      </section>

      {/* Stripe Connect */}
      <section id="stripe-connect" className="scroll-mt-28 p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <CreditCard className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>Выплаты партнёрам · Stripe Connect</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Для автоматических выплат комиссий через Stripe.
          Партнёры смогут подключить свой аккаунт Stripe.
        </p>

        {/* Status-Badges */}
        <div className="flex flex-wrap gap-2">
          <span className="px-2.5 py-1 text-[11px] font-sans uppercase tracking-widest"
                style={{
                  borderRadius: "var(--radius-pill)",
                  border: "1px solid var(--color-line)",
                  background: stripeSdkInstalled ? "rgba(122,156,122,0.16)" : "var(--color-bone)",
                  color: stripeSdkInstalled ? "var(--color-ink)" : "var(--color-ink-mute)",
                }}>
            {stripeSdkInstalled ? "✓ SDK установлен" : "○ SDK отсутствует (npm i stripe)"}
          </span>
          <span className="px-2.5 py-1 text-[11px] font-sans uppercase tracking-widest"
                style={{
                  borderRadius: "var(--radius-pill)",
                  border: "1px solid var(--color-line)",
                  background: stripeEnvSet ? "rgba(122,156,122,0.16)" : "var(--color-bone)",
                  color: stripeEnvSet ? "var(--color-ink)" : "var(--color-ink-mute)",
                }}>
            {stripeEnvSet ? "✓ ENV-ключи заданы" : "○ ENV-ключи отсутствуют"}
          </span>
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="stripe_connect_enabled"
            defaultChecked={settings.stripe_connect_enabled}
            onChange={(e) => setStripeOn(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--color-coral)]"
          />
          <div>
            <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>Активировать Stripe Connect</span>
            <p className="text-xs font-sans mt-0.5" style={hintStyle}>
              Партнёры увидят кнопку «Подключить Stripe» в профиле
            </p>
          </div>
        </label>

        {stripeOn && (
          <>
            <Select
              tone="app"
              label="Режим"
              name="stripe_mode"
              defaultValue={settings.stripe_mode}
              options={[
                { value: "test", label: "Тестовый режим (sk_test_...)" },
                { value: "live", label: "Рабочий режим (sk_live_...)" },
              ]}
              hint="Автоматически определяется по STRIPE_SECRET_KEY"
            />
            <Input
              tone="app"
              label="Publishable Key"
              name="stripe_publishable_key"
              defaultValue={settings.stripe_publishable_key}
              placeholder="pk_live_..."
              hint="Публичный ключ можно сохранить здесь. Secret Key ОБЯЗАТЕЛЬНО должен быть в ENV (STRIPE_SECRET_KEY)."
            />

            <div className="flex items-start gap-2 p-3 text-xs font-sans"
                 style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
              <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
              <div>
                <p className="font-medium" style={{ color: "var(--color-ink)" }}>Шаги настройки Stripe Connect:</p>
                <ol className="list-decimal ml-4 mt-1 space-y-0.5">
                  <li><code style={{ background: "var(--color-paper-warm)", padding: "0 4px" }}>npm install stripe</code></li>
                  <li>В аккаунте Stripe активировать Connect (Standard или Express)</li>
                  <li>Задать ENV: <code>STRIPE_SECRET_KEY</code>, <code>STRIPE_CONNECT_CLIENT_ID</code>, <code>STRIPE_WEBHOOK_SECRET</code></li>
                  <li>Redirect URL в Stripe: <code>{typeof window !== "undefined" ? window.location.origin : ""}/api/affiliate/stripe/callback</code></li>
                  <li>Раскомментировать TODO в <code>src/lib/affiliate/stripe.ts</code> и <code>/api/affiliate/stripe/callback</code></li>
                </ol>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Cookies */}
      <section id="cookies" className="scroll-mt-28 p-5 space-y-3" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <Cookie className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>Cookie-баннер</h2>
        </div>
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="cookie_banner_aktiv"
            defaultChecked={settings.cookie_banner_aktiv}
            className="mt-0.5 w-4 h-4 accent-[var(--color-coral)]"
          />
          <div>
            <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>Показывать cookie-баннер</span>
            <p className="text-xs font-sans mt-0.5" style={hintStyle}>
              Рекомендуется всегда держать включённым для соответствия GDPR
            </p>
          </div>
        </label>
      </section>

      <div className="flex justify-end">
        <Button variant="step" type="submit" loading={isPending}>Сохранить все настройки</Button>
      </div>
    </form>
  );
}
