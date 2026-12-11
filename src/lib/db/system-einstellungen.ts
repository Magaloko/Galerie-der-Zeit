import { query } from "./index";
import type { SystemEinstellungen } from "@/types/affiliate";

const DEFAULTS: SystemEinstellungen = {
  firma_name:            "Galerie der Zeit",
  firma_strasse:         "",
  firma_plz:             "",
  firma_ort:             "",
  firma_land:            "AT",
  firma_email:           "",
  firma_telefon:         "",
  firma_steuer_id:       "",
  firma_ust_id:          "",
  firma_handelsregister: "",
  sepa_absender_iban:    "",
  sepa_absender_bic:     "",
  sepa_absender_name:    "Galerie der Zeit",
  sepa_creditor_id:      "",
  stripe_connect_enabled: false,
  stripe_publishable_key: "",
  stripe_mode:           "test",
  cookie_banner_aktiv:   true,
  analytics_aktiv:       false,
  // Payment Gateways (admin-configurierbar)
  payment_stripe_checkout_enabled: false,
  payment_stripe_checkout_mode:    "test",
  payment_paypal_enabled:          false,
  payment_paypal_client_id:        "",
  payment_paypal_client_secret:    "",
  payment_paypal_mode:             "sandbox",
  payment_nowpayments_enabled:     false,
  payment_nowpayments_api_key:     "",
  payment_nowpayments_ipn_secret:  "",
  payment_nowpayments_payout_address: "",
  payment_nowpayments_environment: "sandbox",
  // Kaspi Pay (Kazakhstan)
  payment_kaspi_enabled:      false,
  payment_kaspi_mode:         "test",
  payment_kaspi_trade_point_id: "",
  payment_kaspi_api_key:      "",
  payment_kaspi_webhook_secret: "",
};

let cache: { value: SystemEinstellungen; expires: number } | null = null;
const CACHE_TTL_MS = 60_000;

/** Alle System-Einstellungen laden (mit 60s cache) */
export async function systemEinstellungenLaden(): Promise<SystemEinstellungen> {
  if (cache && cache.expires > Date.now()) return cache.value;

  try {
    const result = await query<{ schluessel: string; wert: string }>(
      `SELECT schluessel, wert FROM sebo.affiliate_einstellungen
       WHERE schluessel IN (
         'firma_name','firma_strasse','firma_plz','firma_ort','firma_land',
         'firma_email','firma_telefon','firma_steuer_id','firma_ust_id','firma_handelsregister',
         'sepa_absender_iban','sepa_absender_bic','sepa_absender_name','sepa_creditor_id',
         'stripe_connect_enabled','stripe_publishable_key','stripe_mode',
         'cookie_banner_aktiv','analytics_aktiv',
         'payment_stripe_checkout_enabled','payment_stripe_checkout_mode',
         'payment_paypal_enabled','payment_paypal_client_id','payment_paypal_client_secret','payment_paypal_mode',
         'payment_nowpayments_enabled','payment_nowpayments_api_key','payment_nowpayments_ipn_secret',
         'payment_nowpayments_payout_address','payment_nowpayments_environment',
         'payment_kaspi_enabled','payment_kaspi_mode','payment_kaspi_trade_point_id',
         'payment_kaspi_api_key','payment_kaspi_webhook_secret'
       )`
    );

    const settings = { ...DEFAULTS };
    for (const row of result.rows) {
      const key = row.schluessel as keyof SystemEinstellungen;
      if ([
        "stripe_connect_enabled",
        "cookie_banner_aktiv",
        "analytics_aktiv",
        "payment_stripe_checkout_enabled",
        "payment_paypal_enabled",
        "payment_nowpayments_enabled",
        "payment_kaspi_enabled",
      ].includes(key)) {
        (settings as Record<string, unknown>)[key] = row.wert === "true";
      } else if (key === "stripe_mode" || key === "payment_stripe_checkout_mode") {
        (settings as Record<string, unknown>)[key] = row.wert === "live" ? "live" : "test";
      } else if (key === "payment_paypal_mode" || key === "payment_nowpayments_environment") {
        (settings as Record<string, unknown>)[key] = row.wert === "live" ? "live" : "sandbox";
      } else if (key in DEFAULTS) {
        (settings as Record<string, unknown>)[key] = row.wert;
      }
    }

    cache = { value: settings, expires: Date.now() + CACHE_TTL_MS };
    return settings;
  } catch {
    return DEFAULTS;
  }
}

/** Eine System-Einstellung aktualisieren (legt fehlende Keys an) */
export async function systemEinstellungAktualisieren(
  schluessel: keyof SystemEinstellungen,
  wert:       string | number | boolean
): Promise<void> {
  await query(
    `INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, aktualisiert_am)
     VALUES ($1, $2, now())
     ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, aktualisiert_am = now()`,
    [schluessel, String(wert)]
  );
  cache = null;
}

/** Bulk-Update */
export async function systemEinstellungenSpeichern(
  patches: Partial<SystemEinstellungen>
): Promise<void> {
  for (const [key, value] of Object.entries(patches)) {
    if (value !== undefined) {
      await systemEinstellungAktualisieren(
        key as keyof SystemEinstellungen,
        value as string | number | boolean
      );
    }
  }
  cache = null;
}
