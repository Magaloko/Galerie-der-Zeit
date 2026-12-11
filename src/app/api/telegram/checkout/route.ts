import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { sameOriginMutation } from "@/lib/security/request-origin";
import { sendInvoice } from "@/lib/telegram/client";
import { loadBotTokenForAuth } from "@/lib/telegram/webapp-auth";
import { checkoutCommerceContext } from "@/lib/db/medusa-commerce";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { getItemTaxRate } from "@/lib/vat";
import { berechneCart } from "@/lib/cart-berechnung";
import { inventoryKonflikt, produktHoldIstAktiv } from "@/lib/checkout-availability";
import type { CartItem } from "@/types/commerce";

export const dynamic     = "force-dynamic";
export const maxDuration = 15;

/* ──────────────────────────────────────────────────────────────────────────
 * POST /api/telegram/checkout
 *
 * Body: { items: [{produkt_id, name, menge, einzelpreis_cents}, ...] }
 *
 * Flow:
 *   1. Session-Cookie prüfen → Customer-Lookup
 *   2. Items gegen DB validieren (Preis-Manipulation verhindern!)
 *   3. sendInvoice an chat_id mit aktuellen Preisen + Provider-Token
 *   4. Telegram zeigt natives Payment-Sheet im WebView
 *
 * Webhook-Folge (separater Endpoint):
 *   - pre_checkout_query → Pending-Order + Inventory atomar reservieren, erst dann ok=true
 *   - successful_payment → vorbereitete Order bezahlen, Cart leeren, Notification
 *
 * Provider-Token ist sensibel — kommt aus ENV. Wenn nicht gesetzt → 503
 * mit klarer Anleitung wie er beim BotFather aktiviert wird.
 * ────────────────────────────────────────────────────────────────────────── */

const PROVIDER_TOKEN_ENV = "TELEGRAM_PAYMENTS_PROVIDER_TOKEN";

function inventoryConflict(message: string) {
  const conflict = inventoryKonflikt(message);
  return NextResponse.json(conflict.body, { status: conflict.status });
}

interface InboundItem {
  produkt_id:        string;
  variant_id?:       string | null;
  name?:             string;
  menge:             number;
  einzelpreis_cents?: number;
}

interface ValidatedItem {
  produkt_id:    string;
  variant_id?:   string | null;
  name:          string;
  menge:         number;
  preisCents:    number;     // SERVER-Preis, nicht client-input
}

export async function POST(req: NextRequest) {
  if (!sameOriginMutation(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  // Schaufenster-Modus: kein Telegram-Payment/sendInvoice (fail-closed).
  const { kaufenGesperrt } = await import("@/lib/db/feature-flags");
  if (await kaufenGesperrt()) {
    return NextResponse.json(
      { error: "Purchases are temporarily unavailable — please message our curator." },
      { status: 403 },
    );
  }

  const session = await getWebAppSession();
  if (!session || session.role !== "customer" || !session.customerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const providerToken = process.env[PROVIDER_TOKEN_ENV];
  if (!providerToken) {
    return NextResponse.json({
      error: "Telegram payments are currently unavailable. Please contact our curator to place an order.",
    }, { status: 503 });
  }

  const botToken = await loadBotTokenForAuth();
  if (!botToken) {
    return NextResponse.json({ error: "Catalog temporarily unavailable. Please try again later." }, { status: 503 });
  }

  let body: { items?: InboundItem[] };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const inbound = Array.isArray(body.items) ? body.items : [];
  if (inbound.length === 0) {
    return NextResponse.json({ error: "Your cart is empty" }, { status: 400 });
  }

  // ── Server-side Commerce Validation ─────────────────────────────────────
  // Niemals dem Client-Preis vertrauen — wir laden frische Preise, Varianten,
  // Sales-Channel-Kontext und Shipping serverseitig.
  const ids = Array.from(new Set(inbound.map(i => i.produkt_id)));
  const dbProdukte = await query<{
    id: string; name: string; slug: string; preis: string; lagerbestand: number;
    verkauft: boolean; reserviert_bis: Date | null; waehrung: string;
    b2c_mode: string | null; b2b_preis_cents: number | null;
    tax_exempt: boolean; ist_seminar: boolean; hauptbild_url: string | null;
  }>(
    `SELECT p.id, p.name, p.slug, p.preis, p.lagerbestand, p.verkauft, p.reserviert_bis, p.waehrung,
            p.b2c_mode, p.b2b_preis_cents, p.tax_exempt, p.ist_seminar,
            (SELECT pb.url FROM sebo.produktbilder pb
             WHERE pb.produkt_id = p.id AND pb.ist_hauptbild = true LIMIT 1) AS hauptbild_url
     FROM sebo.produkte p
     WHERE p.id = ANY($1::uuid[])`,
    [ids],
  );
  if (dbProdukte.rows.length !== ids.length) {
    return NextResponse.json({ error: "One of the pieces is no longer available. Please refresh your cart." }, { status: 400 });
  }

  const variantIds = Array.from(new Set(inbound.map(i => i.variant_id).filter((id): id is string => Boolean(id))));
  const variantsRes = variantIds.length > 0
    ? await query<{
        id: string; produkt_id: string; title: string; sku: string | null;
        preis_cents: number | null; waehrung: string | null;
        inventory_quantity: number; allow_backorder: boolean; manage_inventory: boolean; aktiv: boolean;
      }>(
        `SELECT id, produkt_id, title, sku, preis_cents, waehrung,
                inventory_quantity, allow_backorder, manage_inventory, aktiv
         FROM sebo.product_variants
         WHERE id = ANY($1::uuid[])`,
        [variantIds],
      )
    : { rows: [] as Array<{
        id: string; produkt_id: string; title: string; sku: string | null;
        preis_cents: number | null; waehrung: string | null;
        inventory_quantity: number; allow_backorder: boolean; manage_inventory: boolean; aktiv: boolean;
      }> };
  if (variantsRes.rows.length !== variantIds.length) {
    return NextResponse.json({ error: "One of the variants is no longer available. Please refresh your cart." }, { status: 400 });
  }
  const variantMap = new Map(variantsRes.rows.map(v => [v.id, v]));

  const settings = await systemEinstellungenLaden();
  const eigenLand = settings.firma_land || "AT";

  const custRes = await query<{ telegram_chat_id: string | null; customer_type: string; email: string | null; vorname: string | null; nachname: string | null }>(
    `SELECT telegram_chat_id, customer_type, email, vorname, nachname FROM sebo.customers WHERE id = $1`,
    [session.customerId],
  );
  const customer = custRes.rows[0];
  const chatId = customer?.telegram_chat_id ? Number(customer.telegram_chat_id) : null;
  if (!customer || !chatId) {
    return NextResponse.json({ error: "Please link your profile to Telegram first." }, { status: 400 });
  }

  const cartItems: CartItem[] = [];
  for (const item of inbound) {
    const menge = Math.max(1, Math.floor(item.menge));
    const dbItem = dbProdukte.rows.find(p => p.id === item.produkt_id);
    if (!dbItem) {
      return NextResponse.json({ error: `Piece not found: ${item.produkt_id}` }, { status: 400 });
    }
    const variant = item.variant_id ? variantMap.get(item.variant_id) : null;
    if (variant && variant.produkt_id !== dbItem.id) {
      return NextResponse.json({ error: `Variant does not belong to "${dbItem.name}"` }, { status: 400 });
    }
    if (dbItem.verkauft || dbItem.lagerbestand < menge) {
      return inventoryConflict(`Out of stock: ${dbItem.name}`);
    }
    if (produktHoldIstAktiv(dbItem.reserviert_bis)) {
      return inventoryConflict(`Piece is reserved: ${dbItem.name}`);
    }
    if (variant && !variant.aktiv) {
      return inventoryConflict(`Variant unavailable: ${variant.title}`);
    }
    if (variant?.manage_inventory && !variant.allow_backorder && variant.inventory_quantity < menge) {
      return inventoryConflict(`Out of stock: ${variant.title}`);
    }

    cartItems.push({
      produkt_id:        dbItem.id,
      variant_id:        variant?.id ?? null,
      variant_title:     variant?.title ?? null,
      sku:               variant?.sku ?? null,
      slug:              dbItem.slug,
      name:              variant ? `${dbItem.name} · ${variant.title}` : dbItem.name,
      waehrung:          normalisiereWaehrung(variant?.waehrung ?? dbItem.waehrung),
      bild_url:          dbItem.hauptbild_url,
      einzelpreis_cents: variant?.preis_cents ?? Math.round(parseFloat(dbItem.preis) * 100),
      menge,
      tax_rate:          getItemTaxRate({ tax_exempt: dbItem.tax_exempt, liefer_land: eigenLand, reverse_charge: false }),
      tax_exempt:        dbItem.tax_exempt,
      ist_seminar:       dbItem.ist_seminar,
      max_menge:         variant?.manage_inventory && !variant.allow_backorder ? variant.inventory_quantity : dbItem.lagerbestand,
    });
  }

  const currencies = new Set(cartItems.map(i => normalisiereWaehrung(i.waehrung)));
  if (currencies.size > 1) {
    return NextResponse.json({ error: "Cannot pay for items in different currencies in a single order" }, { status: 400 });
  }
  const currency = Array.from(currencies)[0] ?? "USD";
  const preliminarySubtotal = cartItems.reduce((acc, item) => acc + item.einzelpreis_cents * item.menge, 0);

  const commerceContext = await checkoutCommerceContext({
    sales_channel_handle: "telegram",
    shipping_option_id: null,
    currency,
    subtotal_cents: preliminarySubtotal,
    customer_type: customer.customer_type,
    liefer_land: eigenLand,
    produkt_ids: ids,
    variant_ids: variantIds,
  });
  if (commerceContext.unavailable_product_ids.size > 0) {
    return inventoryConflict("At least one piece is not available in Telegram");
  }
  for (const item of cartItems) {
    const variantOverridePreis = item.variant_id ? commerceContext.variant_price_overrides.get(item.variant_id) : undefined;
    const overridePreis = variantOverridePreis ?? commerceContext.price_overrides.get(item.produkt_id);
    if (overridePreis != null && overridePreis >= 0) item.einzelpreis_cents = overridePreis;
  }

  const berechnung = berechneCart({
    items: cartItems,
    versand_cents: commerceContext.versand_cents,
  });

  const orderInput = {
    customer_id: session.customerId,
    customer_email: customer.email ?? null,
    customer_name: [customer.vorname, customer.nachname].filter(Boolean).join(" ") || null,
    items: cartItems.map((i, idx) => ({
      produkt_id:        i.produkt_id,
      variant_id:        i.variant_id ?? undefined,
      produkt_name:      i.name,
      produkt_slug:      i.slug,
      produkt_bild_url:  i.bild_url ?? undefined,
      menge:             i.menge,
      einzelpreis_cents: i.einzelpreis_cents,
      tax_rate:          i.tax_rate,
      tax_amount_cents:  berechnung.item_details[idx]?.tax_amount_cents ?? 0,
      tax_exempt:        i.tax_exempt,
    })),
    subtotal_cents: berechnung.subtotal_cents,
    rabatt_cents: 0,
    versand_cents: berechnung.versand_cents,
    tax_total_cents: berechnung.tax_total_cents,
    total_cents: berechnung.total_cents,
    waehrung: currency,
    sales_channel_id: commerceContext.sales_channel_id ?? undefined,
    shipping_option_id: commerceContext.shipping_option_id ?? undefined,
    price_list_id: commerceContext.price_list_id ?? undefined,
    customer_type: customer.customer_type,
  };

  const sessionRes = await query<{ id: string }>(
    `INSERT INTO sebo.telegram_checkout_sessions
       (customer_id, telegram_chat_id, currency, subtotal_cents, rabatt_cents, versand_cents,
        tax_total_cents, total_cents, sales_channel_id, shipping_option_id, price_list_id,
        items, order_input, commerce_context)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb)
     RETURNING id`,
    [
      session.customerId,
      chatId,
      currency,
      berechnung.subtotal_cents,
      0,
      berechnung.versand_cents,
      berechnung.tax_total_cents,
      berechnung.total_cents,
      commerceContext.sales_channel_id,
      commerceContext.shipping_option_id,
      commerceContext.price_list_id,
      JSON.stringify(cartItems.map(i => ({ produkt_id: i.produkt_id, variant_id: i.variant_id, name: i.name, menge: i.menge, einzelpreis_cents: i.einzelpreis_cents }))),
      JSON.stringify(orderInput),
      JSON.stringify({
        sales_channel: commerceContext.sales_channel_handle,
        shipping_option_id: commerceContext.shipping_option_id,
        price_list_id: commerceContext.price_list_id,
        versand_cents: commerceContext.versand_cents,
      }),
    ],
  );

  const validated: ValidatedItem[] = cartItems.map(i => ({
    produkt_id: i.produkt_id,
    variant_id: i.variant_id ?? null,
    name: i.name,
    menge: i.menge,
    preisCents: i.einzelpreis_cents,
  }));
  const payload = JSON.stringify({ sid: sessionRes.rows[0].id });

  try {
    await sendInvoice(botToken, {
      chat_id:        chatId,
      title:          `Galerie der Zeit · ${validated.length} ${validated.length === 1 ? "piece" : "pieces"}`,
      description:    validated.map(v => `${v.menge}× ${v.name}`).join(" · ").slice(0, 250),
      payload,
      provider_token: providerToken,
      currency,
      prices: [
        ...validated.map(v => ({
          label:  `${v.menge}× ${v.name.slice(0, 40)}`,
          amount: v.preisCents * v.menge,
        })),
        ...(commerceContext.versand_cents > 0 ? [{ label: "Shipping", amount: commerceContext.versand_cents }] : []),
      ],
      need_name:               true,
      need_email:              false,
      need_shipping_address:   true,
      // Versandadresse erfassen, aber keine dynamischen Versandoptionen
      // anfordern. `is_flexible=true` würde einen shipping_query-Webhook
      // voraussetzen; Versand wird nach Bestellung vom Kurator abgestimmt.
      is_flexible:             false,
    });
    return NextResponse.json({ ok: true, total_cents: berechnung.total_cents, session_id: sessionRes.rows[0].id });
  } catch (err) {
    console.error("[/api/telegram/checkout sendInvoice]", err);
    return NextResponse.json({
      error: "Could not open payment. Please try again or contact our curator.",
    }, { status: 500 });
  }
}

function normalisiereWaehrung(value: string | null | undefined): "KZT" | "EUR" | "USD" | "RUB" {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "USD";
}
