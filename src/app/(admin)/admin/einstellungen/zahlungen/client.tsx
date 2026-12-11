"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Info, CreditCard, Wallet, Bitcoin, QrCode } from "lucide-react";
import { paymentSettingsSpeichernAction } from "./actions";
import type { SystemEinstellungen } from "@/types/affiliate";

interface Props {
  settings: SystemEinstellungen;
  baseUrl: string;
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

function maskSecret(secret: string) {
  if (!secret) return "";
  if (secret.length <= 10) return "••••";
  return `${secret.slice(0, 4)}••••••${secret.slice(-4)}`;
}

export function PaymentSettingsForm({ settings, baseUrl }: Props) {
  const [state, formAction, isPending] = useActionState(paymentSettingsSpeichernAction, null);

  // Lokale Toggle-States, damit erweiterte Felder sofort erscheinen
  const [stripeEnabled, setStripeEnabled] = useState(settings.payment_stripe_checkout_enabled);
  const [paypalEnabled, setPaypalEnabled] = useState(settings.payment_paypal_enabled);
  const [nowEnabled, setNowEnabled] = useState(settings.payment_nowpayments_enabled);
  const [kaspiEnabled, setKaspiEnabled] = useState(settings.payment_kaspi_enabled);

  return (
    <form action={formAction} className="space-y-5">
      {state?.ok && (
        <div className="flex items-center gap-3 p-4 text-sm font-sans"
             style={{ background: "rgba(122,156,122,0.14)", border: "1px solid var(--color-line)", color: "var(--color-ink)", borderRadius: "var(--radius-app)" }}>
          <CheckCircle2 className="w-4 h-4" style={{ color: "var(--color-coral)" }} /> Настройки оплаты сохранены.
        </div>
      )}
      {state?.fehler && (
        <div className="flex items-center gap-3 p-4 text-sm font-sans"
             style={{ background: "rgba(194,71,71,0.10)", border: "1px solid var(--color-vintage-burgundy)", color: "var(--color-vintage-burgundy)", borderRadius: "var(--radius-app)" }}>
          <AlertCircle className="w-4 h-4" /> {state.fehler}
        </div>
      )}

      {/* Stripe Checkout */}
      <section className="p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <CreditCard className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>Stripe Checkout</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Оплата банковскими картами через Stripe. Требуется аккаунт Stripe и секретный ключ в ENV <code>STRIPE_SECRET_KEY</code>.
        </p>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="payment_stripe_checkout_enabled"
            defaultChecked={settings.payment_stripe_checkout_enabled}
            onChange={(e) => setStripeEnabled(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--color-coral)]"
          />
          <div>
            <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>Активировать Stripe Checkout</span>
            <p className="text-xs font-sans mt-0.5" style={hintStyle}>Показывать «Оплатить картой» в корзине</p>
          </div>
        </label>

        {stripeEnabled && (
          <Select
            tone="app"
            label="Режим"
            name="payment_stripe_checkout_mode"
            defaultValue={settings.payment_stripe_checkout_mode}
            options={[
              { value: "test", label: "Тестовый (Stripe Test Mode)" },
              { value: "live", label: "Рабочий (Stripe Live Mode)" },
            ]}
            hint="В рабочем режиме используются реальные платежи."
          />
        )}
      </section>

      {/* PayPal */}
      <section className="p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <Wallet className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>PayPal</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Оплата через PayPal REST API. Клиент сохраняется в БД, секретный ключ — в ENV <code>PAYPAL_CLIENT_SECRET</code>.
        </p>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="payment_paypal_enabled"
            defaultChecked={settings.payment_paypal_enabled}
            onChange={(e) => setPaypalEnabled(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--color-coral)]"
          />
          <div>
            <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>Активировать PayPal</span>
            <p className="text-xs font-sans mt-0.5" style={hintStyle}>Показывать «PayPal» в корзине</p>
          </div>
        </label>

        {paypalEnabled && (
          <div className="space-y-4">
            <Select
              tone="app"
              label="Режим"
              name="payment_paypal_mode"
              defaultValue={settings.payment_paypal_mode}
              options={[
                { value: "sandbox", label: "Sandbox (developer.paypal.com)" },
                { value: "live", label: "Рабочий (Live API)" },
              ]}
            />
            <Input
              tone="app"
              label="Client ID"
              name="payment_paypal_client_id"
              defaultValue={settings.payment_paypal_client_id}
              placeholder="Abc123..."
              hint="Публичный Client ID приложения PayPal."
            />
            <div className="space-y-1.5">
              <label className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>Client Secret</label>
              {settings.payment_paypal_client_secret && (
                <div
                  className="text-xs font-mono px-3 py-2 rounded border"
                  style={{ background: "var(--color-background)", borderColor: "var(--color-border)", color: "var(--color-muted-foreground)" }}
                >
                  {maskSecret(settings.payment_paypal_client_secret)}
                </div>
              )}
              <input
                type="password"
                name="payment_paypal_client_secret"
                placeholder={settings.payment_paypal_client_secret ? "Новый secret..." : "Client Secret"}
                className="w-full px-4 py-2.5 text-sm font-sans font-mono text-[var(--color-ink)] placeholder:text-[var(--color-ink-mute)] focus:outline-none focus:border-[var(--color-coral)]"
                style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)" }}
              />
              <p className="text-xs font-sans" style={hintStyle}>Секретный ключ приложения PayPal. Хранится зашифрованно.</p>
            </div>
          </div>
        )}
      </section>

      {/* NOWPayments */}
      <section className="p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <Bitcoin className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>NOWPayments (Крипто)</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Приём криптовалют (BTC, ETH, USDT и др.) через NOWPayments. Выплаты на указанный кошелёк.
        </p>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="payment_nowpayments_enabled"
            defaultChecked={settings.payment_nowpayments_enabled}
            onChange={(e) => setNowEnabled(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--color-coral)]"
          />
          <div>
            <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>Активировать NOWPayments</span>
            <p className="text-xs font-sans mt-0.5" style={hintStyle}>Показывать «Оплатить криптой» в корзине</p>
          </div>
        </label>

        {nowEnabled && (
          <div className="space-y-4">
            <Select
              tone="app"
              label="Режим"
              name="payment_nowpayments_environment"
              defaultValue={settings.payment_nowpayments_environment}
              options={[
                { value: "sandbox", label: "Sandbox (api-sandbox.nowpayments.io)" },
                { value: "live", label: "Рабочий (api.nowpayments.io)" },
              ]}
            />
            <Input
              tone="app"
              label="API Key"
              name="payment_nowpayments_api_key"
              defaultValue={settings.payment_nowpayments_api_key}
              placeholder="AAAA-BBBB-CCCC-DDDD"
            />
            <div className="space-y-1.5">
              <label className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>IPN Secret</label>
              {settings.payment_nowpayments_ipn_secret && (
                <div
                  className="text-xs font-mono px-3 py-2 rounded border"
                  style={{ background: "var(--color-background)", borderColor: "var(--color-border)", color: "var(--color-muted-foreground)" }}
                >
                  {maskSecret(settings.payment_nowpayments_ipn_secret)}
                </div>
              )}
              <input
                type="password"
                name="payment_nowpayments_ipn_secret"
                placeholder={settings.payment_nowpayments_ipn_secret ? "Новый IPN Secret..." : "IPN Secret"}
                className="w-full px-4 py-2.5 text-sm font-sans font-mono text-[var(--color-ink)] placeholder:text-[var(--color-ink-mute)] focus:outline-none focus:border-[var(--color-coral)]"
                style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)" }}
              />
            </div>
            <Input
              tone="app"
              label="Адрес выплат"
              name="payment_nowpayments_payout_address"
              defaultValue={settings.payment_nowpayments_payout_address}
              placeholder="0x... / bc1... / TRC20-адрес"
              hint="Адрес кошелька для получения крипто-выплат."
            />
          </div>
        )}

        <div className="flex items-start gap-2 p-3 text-xs font-sans"
             style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
          <div>
            <p className="font-medium" style={{ color: "var(--color-ink)" }}>Настройка NOWPayments:</p>
            <ol className="list-decimal ml-4 mt-1 space-y-0.5">
              <li>Создать аккаунт на nowpayments.io и получить API Key.</li>
              <li>Включить IPN и задать URL: <code>{baseUrl}/api/payment/nowpayments/webhook</code>.</li>
              <li>Скопировать IPN Secret в поле выше.</li>
              <li>Указать адрес кошелька для выплат в настройках NOWPayments.</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Kaspi Pay */}
      <section className="p-5 space-y-4" style={cardStyle}>
        <div className="flex items-center gap-2 pb-3" style={dividerStyle}>
          <QrCode className="w-4 h-4" style={{ color: "var(--color-coral)" }} />
          <h2 style={h2Style}>Kaspi Pay (Казахстан)</h2>
        </div>
        <p className="text-xs font-sans" style={hintStyle}>
          Оплата через Kaspi.kz: редирект на страницу Kaspi, Push-уведомление или QR. Для работы нужен активный мерчант-аккаунт Kaspi Pay и ключи API v2.
        </p>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="payment_kaspi_enabled"
            defaultChecked={settings.payment_kaspi_enabled}
            onChange={(e) => setKaspiEnabled(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--color-coral)]"
          />
          <div>
            <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>Активировать Kaspi Pay</span>
            <p className="text-xs font-sans mt-0.5" style={hintStyle}>Показывать «Оплатить через Kaspi» в корзине</p>
          </div>
        </label>

        {kaspiEnabled && (
          <div className="space-y-4">
            <Select
              tone="app"
              label="Режим"
              name="payment_kaspi_mode"
              defaultValue={settings.payment_kaspi_mode}
              options={[
                { value: "test", label: "Тестовый (testpay.kaspi.kz)" },
                { value: "live", label: "Рабочий (pay.kaspi.kz)" },
              ]}
              hint="Сначала включите тестовый режим и попробуйте тестовый платёж."
            />
            <Input
              tone="app"
              label="Trade Point ID"
              name="payment_kaspi_trade_point_id"
              defaultValue={settings.payment_kaspi_trade_point_id}
              placeholder="12345678"
              hint="Идентификатор торговой точки из личного кабинета Kaspi Pay."
            />
            <div className="space-y-1.5">
              <label className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>Api Key</label>
              {settings.payment_kaspi_api_key && (
                <div
                  className="text-xs font-mono px-3 py-2 rounded border"
                  style={{ background: "var(--color-background)", borderColor: "var(--color-border)", color: "var(--color-muted-foreground)" }}
                >
                  {maskSecret(settings.payment_kaspi_api_key)}
                </div>
              )}
              <input
                type="password"
                name="payment_kaspi_api_key"
                placeholder={settings.payment_kaspi_api_key ? "Новый Api Key..." : "Api Key"}
                className="w-full px-4 py-2.5 text-sm font-sans font-mono text-[var(--color-ink)] placeholder:text-[var(--color-ink-mute)] focus:outline-none focus:border-[var(--color-coral)]"
                style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)" }}
              />
              <p className="text-xs font-sans" style={hintStyle}>Ключ для подписи запросов HMAC-SHA256 и авторизации Bearer.</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>Webhook Secret (опционально)</label>
              {settings.payment_kaspi_webhook_secret && (
                <div
                  className="text-xs font-mono px-3 py-2 rounded border"
                  style={{ background: "var(--color-background)", borderColor: "var(--color-border)", color: "var(--color-muted-foreground)" }}
                >
                  {maskSecret(settings.payment_kaspi_webhook_secret)}
                </div>
              )}
              <input
                type="password"
                name="payment_kaspi_webhook_secret"
                placeholder={settings.payment_kaspi_webhook_secret ? "Новый Webhook Secret..." : "Webhook Secret"}
                className="w-full px-4 py-2.5 text-sm font-sans font-mono text-[var(--color-ink)] placeholder:text-[var(--color-ink-mute)] focus:outline-none focus:border-[var(--color-coral)]"
                style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)" }}
              />
              <p className="text-xs font-sans" style={hintStyle}>Для проверки подлинности уведомлений от Kaspi. URL: /api/payment/kaspi/webhook</p>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2 p-3 text-xs font-sans"
             style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
          <div>
            <p className="font-medium" style={{ color: "var(--color-ink)" }}>Как получить ключи:</p>
            <ol className="list-decimal ml-4 mt-1 space-y-0.5">
              <li>Личный кабинет Kaspi Pay → раздел API / Интеграция.</li>
              <li>Подать заявку на подключение API v2 (eCommerce).</li>
              <li>Скопировать TradePointId и ApiKey.</li>
              <li>Указать Webhook URL: <code>{baseUrl}/api/payment/kaspi/webhook</code>.</li>
              <li>Сначала тестировать в testpay.kaspi.kz, затем переключить на pay.kaspi.kz.</li>
            </ol>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <Button variant="step" type="submit" loading={isPending}>Сохранить настройки оплаты</Button>
      </div>
    </form>
  );
}
