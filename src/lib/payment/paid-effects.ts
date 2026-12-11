import { orderById } from "@/lib/db/orders";
import { couponNutzungVerbuchen } from "@/lib/db/coupons";
import {
  loyaltyPunkteEinloesen,
  loyaltyPunkteFuerBetrag,
  loyaltyPunkteGutschreiben,
  loyaltySettingsLaden,
} from "@/lib/db/loyalty";
import { orderSetPaymentStatus } from "@/lib/db/order-payment";
import {
  paidEffectComplete,
  paidEffectFail,
  paidEffectReserve,
  type PaidEffectType,
} from "@/lib/db/paid-effects";
import { sendEmailStrict } from "@/lib/email";
import { notifyOrderPaidStrict } from "@/lib/notifications/customer-telegram";
import { escapeHtml } from "@/lib/utils/escape-html";
import { formatPreis, type Currency } from "@/lib/utils/preis";

/**
 * Providerneutraler, replay-sicherer Paid-Finalizer.
 * Coupon und Loyalty besitzen je Order eigene DB-Idempotenzanker. Fehler bei
 * Loyalty oder Mail werden weitergeworfen, damit Provider/Operator retryen.
 */
export async function orderPaidFinalisieren(orderId: string): Promise<void> {
  const order = await orderById(orderId);
  if (!order || !(order.status === "paid"
    || (["fulfilled", "completed"].includes(order.status) && order.payment_status === "paid"))) {
    throw new Error(`Paid-Finalisierung benötigt eine bezahlte Order: ${orderId}`);
  }

  const effects: Array<{ type: PaidEffectType; run: () => Promise<void> }> = [
    {
      type: "coupon",
      run: async () => {
        if (!order.coupon_id) return;
        try {
          await couponNutzungVerbuchen({
            coupon_id: order.coupon_id,
            order_id: order.id,
            customer_id: order.customer_id ?? undefined,
            customer_email: order.customer_email,
            rabatt_cents: order.rabatt_cents,
          });
        } catch (err) {
          await orderSetPaymentStatus(order.id, "paid", {
            coupon_reconciliation_required: true,
            coupon_reconciliation_error: err instanceof Error ? err.message : String(err),
          });
        }
      },
    },
    {
      type: "loyalty_redeem",
      run: async () => {
        if (!order.customer_id || (order.pending_loyalty_points ?? 0) <= 0) return;
        await loyaltyPunkteEinloesen({
          customerId: order.customer_id,
          orderId: order.id,
          points: order.pending_loyalty_points ?? 0,
          rabattCents: order.loyalty_discount_cents ?? 0,
          description: `Im Checkout eingelöst für Bestellung ${order.id.slice(0, 8)}`,
        });
      },
    },
    {
      type: "loyalty_credit",
      run: async () => {
        if (!order.customer_id) return;
        const settings = await loyaltySettingsLaden();
        const points = loyaltyPunkteFuerBetrag(order.subtotal_cents, settings);
        if (points <= 0) return;
        await loyaltyPunkteGutschreiben({
          customerId: order.customer_id,
          orderId: order.id,
          points,
          description: `Punkte für Bestellung ${order.id.slice(0, 8)}`,
        });
      },
    },
    {
      type: "notification",
      run: async () => {
        await notifyOrderPaidStrict(order.id);
      },
    },
    {
      type: "email",
      run: async () => {
        await sendEmailStrict({
          to: [{ email: order.customer_email, name: order.customer_name ?? "" }],
          subject: `Заказ #GDT-${order.order_number} подтверждён`,
          htmlContent: bestellungBestaetigungMail(order),
          tags: ["bestellung-bestaetigt"],
        });
      },
    },
  ];

  for (const effect of effects) {
    const leaseToken = await paidEffectReserve(order.id, effect.type);
    if (!leaseToken) continue;
    try {
      await effect.run();
      await paidEffectComplete(order.id, effect.type, leaseToken);
    } catch (err) {
      await paidEffectFail(order.id, effect.type, leaseToken, err);
      throw err;
    }
  }
}

/**
 * Startet persistierte Paid-Effekte synchron, ohne den bereits committed
 * Payment-/Webhook-Pfad zurückzuwerfen. Fehlgeschlagene Jobs bleiben retrybar.
 */
export async function orderPaidFinalisierungAnstossen(orderId: string): Promise<boolean> {
  try {
    await orderPaidFinalisieren(orderId);
    return true;
  } catch (err) {
    console.error(`[paid-effects] Retry erforderlich für Order ${orderId}:`, err);
    return false;
  }
}

function bestellungBestaetigungMail(order: NonNullable<Awaited<ReturnType<typeof orderById>>>): string {
  const fmt = (value: number) => formatPreis(value, orderCurrency(order.waehrung));
  const items = (order.items ?? []).map(item => `
    <tr>
      <td style="padding:12px 0;color:#4A2C1A;">${item.menge}× ${escapeHtml(item.produkt_name)}</td>
      <td style="padding:12px 0;text-align:right;color:#4A2C1A;">${fmt(item.zeile_total_cents / 100)}</td>
    </tr>`).join("");
  const anrede = order.customer_name
    ? `Здравствуйте, ${escapeHtml(order.customer_name)}!`
    : "Здравствуйте!";

  return `<!DOCTYPE html><html lang="ru"><body style="font-family:Georgia,serif;background:#F5F0E8;margin:0;padding:40px 20px;">
    <div style="max-width:560px;margin:0 auto;background:#FDFAF5;border:1px solid #C9B89A;padding:48px;">
      <h1 style="color:#4A2C1A;text-align:center;font-weight:normal;">Заказ подтверждён</h1>
      <p style="color:#4A2C1A;line-height:1.7;">${anrede}<br><br>Спасибо за заказ в Galerie der Zeit!</p>
      <p style="color:#8B6F47;">Номер заказа</p><p>GDT-${order.order_number}</p>
      <table style="width:100%;border-collapse:collapse;">${items}
        <tr style="border-top:2px solid #C9B89A;"><td>Итого к оплате</td><td style="text-align:right;">${fmt(order.total_cents / 100)}</td></tr>
      </table>
      <p><a href="${process.env.NEXTAUTH_URL}/kunde/bestellungen/${order.id}">Открыть заказ</a></p>
    </div></body></html>`;
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
