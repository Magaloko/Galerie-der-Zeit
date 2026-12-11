"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/config";
import { systemEinstellungenSpeichern } from "@/lib/db/system-einstellungen";
import type { SystemEinstellungen } from "@/types/affiliate";

export type PaymentSettingsState = { ok?: boolean; fehler?: string } | null;

const ADMIN_ROLES = new Set(["admin", "superadmin"]);

export async function paymentSettingsSpeichernAction(
  _prev: PaymentSettingsState,
  formData: FormData
): Promise<PaymentSettingsState> {
  const session = await auth();
  if (!session?.user?.role || !ADMIN_ROLES.has(session.user.role)) {
    return { fehler: "Нет прав" };
  }

  const asBool = (name: string) => formData.get(name) === "on";
  const asString = (name: string) => String(formData.get(name) ?? "").trim();

  const patches: Partial<SystemEinstellungen> = {
    // Stripe Checkout
    payment_stripe_checkout_enabled: asBool("payment_stripe_checkout_enabled"),
    payment_stripe_checkout_mode:    asString("payment_stripe_checkout_mode") === "live" ? "live" : "test",
    // PayPal
    payment_paypal_enabled:          asBool("payment_paypal_enabled"),
    payment_paypal_client_id:        asString("payment_paypal_client_id"),
    payment_paypal_client_secret:    asString("payment_paypal_client_secret"),
    payment_paypal_mode:             asString("payment_paypal_mode") === "live" ? "live" : "sandbox",
    // NOWPayments
    payment_nowpayments_enabled:     asBool("payment_nowpayments_enabled"),
    payment_nowpayments_api_key:     asString("payment_nowpayments_api_key"),
    payment_nowpayments_ipn_secret:  asString("payment_nowpayments_ipn_secret"),
    payment_nowpayments_payout_address: asString("payment_nowpayments_payout_address"),
    payment_nowpayments_environment: asString("payment_nowpayments_environment") === "live" ? "live" : "sandbox",
    // Kaspi Pay
    payment_kaspi_enabled:           asBool("payment_kaspi_enabled"),
    payment_kaspi_mode:              asString("payment_kaspi_mode") === "live" ? "live" : "test",
    payment_kaspi_trade_point_id:    asString("payment_kaspi_trade_point_id"),
    payment_kaspi_api_key:           asString("payment_kaspi_api_key"),
    payment_kaspi_webhook_secret:    asString("payment_kaspi_webhook_secret"),
  };

  try {
    await systemEinstellungenSpeichern(patches);
    revalidatePath("/admin/einstellungen/zahlungen");
    revalidatePath("/admin/einstellungen", "layout");
    return { ok: true };
  } catch (err) {
    console.error("[PaymentSettings]", err);
    return { fehler: "Не удалось сохранить" };
  }
}
