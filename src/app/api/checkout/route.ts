import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  CheckoutIdempotencyConflictError,
  InventoryUnavailableError,
  orderByCheckoutIdempotency,
  orderById,
  orderCheckoutIdempotencyFreigeben,
  orderPendingCancelnUndIdempotencyFreigeben,
  orderStripeSessionVerknuepfenWennFrei,
  orderErstellenIdempotent,
} from "@/lib/db/orders";
import { couponValidieren } from "@/lib/db/coupons";
import { customerById } from "@/lib/db/customers";
import { orderPaymentMethodClaimen } from "@/lib/db/order-payment";
import { auth } from "@/lib/auth/config";
import { getStripeServer, stripeKonfiguriert } from "@/lib/stripe-server";
import { berechneCart } from "@/lib/cart-berechnung";
import { findeRabattTier } from "@/lib/db/customer-b2b";
import { checkoutCommerceContext } from "@/lib/db/medusa-commerce";
import { istReverseCharge, getItemTaxRate } from "@/lib/vat";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { rateLimitAsync, getClientIp, tooManyRequestsResponse } from "@/lib/utils/rate-limit";
import { getSiteUrl } from "@/lib/site-url";
import { produktImCheckoutKaufbar } from "@/lib/checkout/product-visibility";
import {
  CHECKOUT_CLIENT_COOKIE,
  checkoutIdempotencySecret,
  checkoutIdempotencySubject,
  checkoutRequestHash,
  stripeCheckoutIdempotencyKey,
  verifyCheckoutIdempotencyKey,
} from "@/lib/checkout/idempotency";
import { checkoutReplayDecision } from "@/lib/checkout/replay";
import { stripeSessionDecision } from "@/lib/checkout/stripe-session";
import { parseCheckoutCurrency } from "@/lib/checkout/currency";
import { inventoryKonflikt, produktHoldIstAktiv } from "@/lib/checkout-availability";
import type { CartItem, Order } from "@/types/commerce";
import type { Currency } from "@/lib/utils/preis";

export const dynamic = "force-dynamic";

const CheckoutSchema = z.object({
  items: z.array(z.object({
    produkt_id: z.string().uuid(),
    variant_id: z.string().uuid().optional(),
    menge:      z.number().int().positive().max(99),
  })).min(1).max(50),
  coupon_code: z.string().optional(),
  sales_channel: z.string().optional(),
  shipping_option_id: z.string().uuid().optional(),
  // Wenn true: Order anlegen, ABER kein Stripe-Session — Client landet im
  // Method-Picker (/checkout/zahlung) und wählt dort. Für Cart-Submit von der
  // Public-Site. Default false (Backwards-Compat für Telegram-Bot etc.).
  picker:      z.boolean().optional(),
});

function inventoryConflict(message: string) {
  const conflict = inventoryKonflikt(message);
  return NextResponse.json(conflict.body, { status: conflict.status });
}

export async function POST(req: NextRequest) {
  // Schaufenster-Modus: Checkout serverseitig sperren (Defense-in-Depth —
  // UI versteckt den Kauf bereits, aber direkte API-Calls hier abweisen).
  // fail-closed: bei DB-Fehler ebenfalls keine Order erzeugen.
  const { kaufenGesperrt } = await import("@/lib/db/feature-flags");
  if (await kaufenGesperrt()) {
    return NextResponse.json(
      { error: "Покупка временно недоступна — оформите запрос через сайт." },
      { status: 403 },
    );
  }

  // Rate-Limit: 30 Checkouts / 10 Min / IP.
  // Hochgesetzt von 10 — bei mehreren Familienmitgliedern hinter NAT oder
  // beim aktiven Testen wurde die alte Schwelle leicht erreicht. 30 erlaubt
  // normales Browser-/Retry-Verhalten ohne den Spam-Schutz aufzugeben.
  const ip = getClientIp(req);
  const rl = await rateLimitAsync(`checkout:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.erlaubt) {
    return tooManyRequestsResponse(
      rl,
      "Слишком много попыток оформления. Подождите несколько минут и попробуйте снова.",
    );
  }

  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Ungültiger JSON-Body" }, { status: 400 }); }

  const parsed = CheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validierungsfehler", details: parsed.error.flatten() }, { status: 422 });
  }

  // Stripe ist nur für den Legacy-Direct-Flow zwingend. Im Picker-Modus
  // wird der Provider erst später im Method-Picker entschieden.
  if (!parsed.data.picker && !stripeKonfiguriert()) {
    return NextResponse.json({
      error: "Stripe ist nicht konfiguriert. Bitte STRIPE_SECRET_KEY in .env.local setzen.",
    }, { status: 503 });
  }

  // Tracker für Rollback: wenn nach dem Order-Insert (Bestand reserviert) noch
  // etwas fehlschlägt (z.B. Stripe-Session-Erstellung), muss die Order storniert
  // + der Bestand freigegeben werden — sonst Geisterbestellung mit Stuck-Stock.
  let createdOrderId: string | null = null;
  let rollbackIdempotencyKey: string | null = null;
  let providerCreationStarted = false;
  let createdStripeSessionId: string | null = null;

  try {
    // Kundentyp muss vor der Produktsichtbarkeit feststehen: `teaser` ist für
    // B2C gesperrt, für verifizierte B2B-Kunden aber ausdrücklich kaufbar.
    const session = await auth();
    let customer_id:    string | undefined;
    let customer_email: string | undefined;
    let customer_name:  string | undefined;
    let customer_type: "b2c" | "b2b_pending" | "b2b_verified" | "b2b_rejected" = "b2c";
    let ust_id: string | undefined;
    if (session?.user?.role === "customer") {
      const cust = await customerById(session.user.id);
      if (cust) {
        customer_id    = cust.id;
        customer_email = cust.email ?? undefined;
        customer_name  = [cust.vorname, cust.nachname].filter(Boolean).join(" ");
        customer_type  = cust.customer_type;
        ust_id         = cust.ust_id ?? undefined;
      }
    }

    const subject = checkoutIdempotencySubject(
      customer_id,
      req.cookies.get(CHECKOUT_CLIENT_COOKIE)?.value,
    );
    const idempotencyKey = subject
      ? verifyCheckoutIdempotencyKey(
          req.headers.get("Idempotency-Key"),
          subject,
          checkoutIdempotencySecret(),
        )
      : null;
    if (!idempotencyKey || !subject) {
      return NextResponse.json(
        {
          error: "Fehlender, ungültiger oder nicht zu dieser Checkout-Sitzung gehörender Idempotency-Key",
          code: "INVALID_CHECKOUT_ATTEMPT",
          retry_with_new_attempt: true,
        },
        { status: 400 },
      );
    }
    rollbackIdempotencyKey = idempotencyKey;

    const requestHash = checkoutRequestHash({
      subject,
      checkout: parsed.data,
    });
    const replayOrder = await orderByCheckoutIdempotency(idempotencyKey, requestHash);
    if (replayOrder) {
      return checkoutReplayResponse(replayOrder, parsed.data.picker === true, idempotencyKey);
    }

    // 1. Produkte aus DB laden + gegen URL-Manipulation validieren
    const ids = parsed.data.items.map(i => i.produkt_id);
    const produkteRes = await query<{
      id: string; slug: string; name: string; preis: number; waehrung: string;
      b2b_preis_cents: number | null;
      lagerbestand: number; verkauft: boolean; reserviert_bis: Date | null;
      b2c_mode: "visible" | "teaser" | "hidden";
      tax_exempt: boolean; ist_seminar: boolean;
      hauptbild_url: string | null;
    }>(
      `SELECT p.id, p.slug, p.name, p.preis, p.waehrung, p.b2b_preis_cents,
              p.lagerbestand, p.verkauft, p.reserviert_bis, p.b2c_mode,
              p.tax_exempt, p.ist_seminar,
              (SELECT pb.url FROM sebo.produktbilder pb
               WHERE pb.produkt_id = p.id AND pb.ist_hauptbild = true LIMIT 1) AS hauptbild_url
       FROM sebo.produkte p
       WHERE p.id = ANY($1::uuid[])`,
      [ids]
    );

    if (produkteRes.rows.length !== ids.length) {
      return NextResponse.json({ error: "Mindestens ein Produkt existiert nicht" }, { status: 400 });
    }

    const variantIds = Array.from(new Set(parsed.data.items.map(i => i.variant_id).filter((id): id is string => Boolean(id))));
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
      return NextResponse.json({ error: "Mindestens eine Variante existiert nicht" }, { status: 400 });
    }
    const variantMap = new Map(variantsRes.rows.map(v => [v.id, v]));

    const productCurrencies = produkteRes.rows.map(p => parseCheckoutCurrency(p.waehrung));
    if (productCurrencies.some(currency => currency === null)) {
      return NextResponse.json(
        { error: "Mindestens ein Produkt besitzt eine nicht unterstützte Währung" },
        { status: 422 },
      );
    }
    const currencies = new Set(productCurrencies as Currency[]);
    if (currencies.size > 1) {
      return NextResponse.json(
        { error: "В корзине товары в разных валютах. Оформите их отдельными заказами." },
        { status: 400 },
      );
    }
    let orderCurrency = Array.from(currencies)[0] ?? "KZT";

    // Steuer-Land für den НДС-Satz. Default kommt aus den System-Einstellungen
    // (firma_land → "KZ" für diesen Shop). getItemTaxRate() liefert daraus den
    // korrekten Satz (KZ = 12 % НДС) statt eines hartkodierten Werts.
    const sys = await systemEinstellungenLaden();
    const eigenLand = (sys.firma_land || "KZ").toUpperCase();

    // Validierung pro Item
    const cartItems: CartItem[] = [];
    for (const reqItem of parsed.data.items) {
      const p = produkteRes.rows.find(r => r.id === reqItem.produkt_id);
      if (!p) {
        return NextResponse.json({ error: `Produkt ${reqItem.produkt_id} nicht gefunden` }, { status: 400 });
      }
      if (p.verkauft) {
        return inventoryConflict(`"${p.name}" ist nicht mehr verfügbar`);
      }
      if (produktHoldIstAktiv(p.reserviert_bis)) {
        return inventoryConflict(`"${p.name}" ist aktuell reserviert`);
      }
      if (!produktImCheckoutKaufbar(p.b2c_mode, customer_type)) {
        const error = p.b2c_mode === "teaser"
          ? `"${p.name}" ist nur für verifizierte Studios verfügbar`
          : "Produkt nicht verfügbar";
        return NextResponse.json({ error }, { status: 400 });
      }
      const variant = reqItem.variant_id ? variantMap.get(reqItem.variant_id) : null;
      if (reqItem.variant_id && !variant) {
        return NextResponse.json({ error: `Variante ${reqItem.variant_id} nicht gefunden` }, { status: 400 });
      }
      if (variant && variant.produkt_id !== p.id) {
        return NextResponse.json({ error: `Variante gehört nicht zu "${p.name}"` }, { status: 400 });
      }
      if (variant && !variant.aktiv) {
        return inventoryConflict(`Variante "${variant.title}" ist nicht verfügbar`);
      }
      if (reqItem.menge > p.lagerbestand) {
        return inventoryConflict(`Nur ${p.lagerbestand}x "${p.name}" verfügbar`);
      }
      if (variant?.manage_inventory && !variant.allow_backorder && reqItem.menge > variant.inventory_quantity) {
        return inventoryConflict(`Nur ${variant.inventory_quantity}x "${variant.title}" verfügbar`);
      }

      const itemCurrency = parseCheckoutCurrency(variant?.waehrung ?? p.waehrung);
      if (!itemCurrency) {
        return NextResponse.json(
          { error: `"${variant ? `${p.name} · ${variant.title}` : p.name}" besitzt eine nicht unterstützte Währung` },
          { status: 422 },
        );
      }

      cartItems.push({
        produkt_id:        p.id,
        variant_id:        variant?.id ?? null,
        variant_title:     variant?.title ?? null,
        sku:               variant?.sku ?? null,
        slug:              p.slug,
        name:              variant ? `${p.name} · ${variant.title}` : p.name,
        waehrung:          itemCurrency,
        bild_url:          p.hauptbild_url,
        einzelpreis_cents: variant?.preis_cents ?? Math.round(Number(p.preis) * 100),  // wird unten ggf. überschrieben
        menge:             reqItem.menge,
        tax_rate:          getItemTaxRate({ tax_exempt: p.tax_exempt, liefer_land: eigenLand, reverse_charge: false }),
        tax_exempt:        p.tax_exempt,
        ist_seminar:       p.ist_seminar,
        max_menge:         variant?.manage_inventory && !variant.allow_backorder ? variant.inventory_quantity : p.lagerbestand,
      });
    }

    const cartCurrencies = new Set(cartItems.map(i => i.waehrung));
    if (cartCurrencies.size > 1) {
      return NextResponse.json(
        { error: "В корзине товары в разных валютах. Оформите их отдельными заказами." },
        { status: 400 },
      );
    }
    const cartCurrency = parseCheckoutCurrency(Array.from(cartCurrencies)[0]);
    if (!cartCurrency) {
      return NextResponse.json({ error: "Warenkorb besitzt keine unterstützte Währung" }, { status: 422 });
    }
    orderCurrency = cartCurrency;

    // Helper: B2B-Preis-Map für späteren Lookup
    const b2bPreisMap = new Map(produkteRes.rows.map(p => [p.id, p.b2b_preis_cents]));

    // 2. B2B-Preise anwenden (nur für b2b_verified)
    if (customer_type === "b2b_verified") {
      for (const item of cartItems) {
        const b2b = b2bPreisMap.get(item.produkt_id);
        if (b2b && b2b > 0) {
          item.einzelpreis_cents = b2b;
        }
      }
    }

    // 2c. Medusa-Commerce-Layer anwenden: Sales Channel, Price Lists und
    // Shipping Options werden serverseitig aufgelöst. Der Client darf nur einen
    // gewünschten Channel / Shipping-Option übergeben; Preis und Versand kommen
    // immer aus der DB.
    const subtotalVorCommerce = cartItems.reduce((acc, i) => acc + i.einzelpreis_cents * i.menge, 0);
    const commerceContext = await checkoutCommerceContext({
      sales_channel_handle: parsed.data.sales_channel || "website",
      shipping_option_id: parsed.data.shipping_option_id ?? null,
      currency: orderCurrency,
      subtotal_cents: subtotalVorCommerce,
      customer_type,
      liefer_land: eigenLand,
      produkt_ids: ids,
      variant_ids: variantIds,
    });
    if (commerceContext.unavailable_product_ids.size > 0) {
      return inventoryConflict("Mindestens ein Produkt ist in diesem Sales Channel nicht verfügbar");
    }
    for (const item of cartItems) {
      const variantOverridePreis = item.variant_id ? commerceContext.variant_price_overrides.get(item.variant_id) : undefined;
      const overridePreis = variantOverridePreis ?? commerceContext.price_overrides.get(item.produkt_id);
      if (overridePreis != null && overridePreis >= 0) {
        item.einzelpreis_cents = overridePreis;
      }
    }

    // 3. Coupon (falls vorhanden)
    let coupon_id:    string | undefined;
    let coupon_code:  string | undefined;
    let rabatt_cents = 0;
    const subtotal_cents = cartItems.reduce((acc, i) => acc + i.einzelpreis_cents * i.menge, 0);

    if (parsed.data.coupon_code) {
      const v = await couponValidieren({
        code:           parsed.data.coupon_code,
        subtotal_cents,
        customer_type,
        customer_email,
      });
      if (v.ok && v.coupon) {
        coupon_id    = v.coupon.id;
        coupon_code  = v.coupon.code;
        rabatt_cents = v.rabatt_cents ?? 0;
      }
    }

    // 3b. Rabattstaffel (zusätzlich zum Coupon, für B2B)
    const tier = await findeRabattTier(customer_type, subtotal_cents);
    if (tier) {
      const staffelRabatt = Math.round((subtotal_cents - rabatt_cents) * Number(tier.rabatt_prozent) / 100);
      rabatt_cents += staffelRabatt;
    }

    // 3c. Reverse-Charge für B2B mit UID + Lieferland ≠ Inland
    //     (Lieferland wird im Stripe-Checkout abgefragt; hier vorbereiten — finale Anpassung im Webhook)
    //     `sys`/`eigenLand` sind oben bereits geladen (für den НДС-Satz).
    // Wir setzen reverse_charge initial false — bei verifiziertem B2B mit UID + nicht-Inland aktivieren wir
    // den Tax-Rate-Override (Stripe shipping_address_collection liefert dann das Land im Webhook)
    let reverse_charge = false;
    if (customer_type === "b2b_verified" && ust_id) {
      // Wenn Lieferland im Cart noch unbekannt: wir markieren das Order-Feld;
      // wenn der Webhook das Lieferland kennt und es ≠ eigen_land, wird der Status final.
      // Für die initiale Berechnung nutzen wir den User-Default (Billing-Country falls vorhanden)
      reverse_charge = istReverseCharge({
        customer_type,
        ust_id,
        liefer_land: eigenLand,    // optimistisch: noch nicht entschieden
        eigen_land:  eigenLand,
      });
    }

    // Bei aktivem Reverse-Charge → tax_rate aller Items auf 0
    if (reverse_charge) {
      for (const item of cartItems) {
        item.tax_rate = 0;
      }
    }

    // 4. Berechnung
    const berechnung = berechneCart({
      items: cartItems,
      rabatt_cents,
      versand_cents: commerceContext.versand_cents,
    });

    // 5. Order atomar und retry-sicher anlegen (Status 'pending')
    const creation = await orderErstellenIdempotent({
      customer_id,
      customer_email: customer_email ?? "gast@galeriederzeit.com",
      customer_name,
      // tax_amount_cents kommt aus berechnung.item_details (nach Rabatt-Verteilung),
      // damit Σ(Positions-Steuer) === orders.tax_total_cents. Bug #5 Fix.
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
      subtotal_cents:  berechnung.subtotal_cents,
      rabatt_cents:    berechnung.rabatt_cents,
      tax_total_cents: berechnung.tax_total_cents,
      total_cents:     berechnung.total_cents,
      versand_cents:   berechnung.versand_cents,
      waehrung:        orderCurrency,
      // Default-Lieferland kommt aus System-Einstellungen (firma_land). KZ-Shop
      // → 'KZ' → Vor-Ort/Vor-Ort-Anzahlung erscheinen im Method-Picker.
      // Bei Stripe-Checkout wird das Lieferland später überschrieben durch
      // shipping_address_collection.
      billing_address:  { strasse: "", plz: "", ort: "", land: eigenLand },
      shipping_address: { strasse: "", plz: "", ort: "", land: eigenLand },
      customer_type,
      reverse_charge,
      ust_id,
      coupon_id,
      coupon_code,
      versandart: commerceContext.shipping_option_name ?? commerceContext.sales_channel_handle,
      sales_channel_id: commerceContext.sales_channel_id ?? undefined,
      shipping_option_id: commerceContext.shipping_option_id ?? undefined,
      price_list_id: commerceContext.price_list_id ?? undefined,
      checkout_idempotency_key: idempotencyKey,
      checkout_request_hash: requestHash,
    });
    const order = creation.order;
    createdOrderId = creation.created ? order.id : null;

    // Ein paralleler Request kann die Order zwischen frühem Lookup und Insert
    // erstellt haben. Nur der Gewinner startet Provider- und Alert-Side-Effects.
    if (!creation.created) {
      return checkoutReplayResponse(order, parsed.data.picker === true, idempotencyKey);
    }

    // 5a. Critical-Alert: große Bestellung → Admins via Telegram pushen.
    // Schwelle ₸500 000 (= 50 000 000 cents). Best-effort, non-blocking.
    if (berechnung.total_cents >= 500_000_00) {
      void import("@/lib/notifications/admin-telegram").then(({ notifyAdminsCritical }) =>
        notifyAdminsCritical(
          "large_order",
          `Заказ <b>GDT-${order.order_number}</b>\n` +
          `Сумма: <b>${(berechnung.total_cents / 100).toLocaleString("ru-RU")} ₸</b>\n` +
          `Клиент: ${customer_name ?? customer_email ?? "гость"}`,
          `/admin/bestellungen/${order.id}`,
        ),
      ).catch(err => console.error("[large_order alert]", err));
    }

    // 5b. Picker-Modus: Order ist angelegt, Provider-Wahl im Method-Picker.
    //     IDOR-Schutz via HttpOnly-Cookie (kein Token in der URL → kein Leak
    //     über History/Referer/Logs). Cookie wird von Checkout-Seiten +
    //     Zahlungs-Routen geprüft (darfCheckoutBearbeiten).
    if (parsed.data.picker) {
      if (order.checkout_token) {
        const { setCheckoutAccessCookie } = await import("@/lib/checkout/access");
        await setCheckoutAccessCookie(order.id, order.checkout_token);
      }
      return NextResponse.json({
        ok:          true,
        order_id:    order.id,
        redirect_to: `/checkout/zahlung?order=${order.id}`,
        commerce: {
          sales_channel: commerceContext.sales_channel_handle,
          shipping_option_id: commerceContext.shipping_option_id,
          price_list_id: commerceContext.price_list_id,
          versand_cents: commerceContext.versand_cents,
        },
      });
    }

    // 6. Stripe-Checkout-Session erstellen (Legacy-Direct-Flow für Telegram-Bot etc.)
    const stripe = getStripeServer();
    const baseUrl = getSiteUrl();

    if (!(await orderPaymentMethodClaimen(order.id, "stripe_card"))) {
      return NextResponse.json(
        { error: "Für diese Bestellung wurde bereits eine andere Zahlungsart gewählt" },
        { status: 409 },
      );
    }

    const claimedOrder = await orderById(order.id);
    if (!claimedOrder || claimedOrder.status !== "pending") {
      return NextResponse.json({ error: "Bestellung ist nicht mehr zahlbar" }, { status: 409 });
    }
    const claimedCurrency = parseCheckoutCurrency(claimedOrder.waehrung);
    if (!claimedCurrency) {
      return NextResponse.json({ error: "Bestellung besitzt eine nicht unterstützte Währung" }, { status: 500 });
    }
    const stripeLineItems = [{
      price_data: {
        currency: claimedCurrency.toLowerCase(),
        unit_amount: claimedOrder.total_cents,
        product_data: {
          name: `Bestellung GDT-${claimedOrder.order_number}`,
          metadata: { order_id: claimedOrder.id },
        },
      },
      quantity: 1,
    }];

    providerCreationStarted = true;
    const stripeSession = await stripe.checkout.sessions.create({
      mode:               "payment",
      payment_method_types: ["card", "paypal", "sepa_debit"],
      line_items: stripeLineItems,
      customer_email: customer_email,
      success_url:    `${baseUrl}/checkout/erfolg/${order.id}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:     `${baseUrl}/warenkorb?canceled=true`,
      metadata: {
        order_id:    order.id,
        customer_id: customer_id ?? "",
      },
      payment_intent_data: {
        metadata: { order_id: order.id },
      },
      shipping_address_collection: {
        allowed_countries: ["DE", "AT", "CH", "NL", "BE", "FR", "IT", "ES", "PL"],
      },
      automatic_tax: { enabled: false },
      locale: "de",
    }, { idempotencyKey: stripeCheckoutIdempotencyKey(order.id) });
    createdStripeSessionId = stripeSession.id;

    // 7. Stripe-Session nur an eine freie oder bereits identische Order binden.
    const boundOrder = await orderStripeSessionVerknuepfenWennFrei(order.id, stripeSession.id);
    if (!boundOrder) {
      throw new Error("Order besitzt bereits eine andere Stripe-Session");
    }
    if (boundOrder.status !== "pending") {
      return checkoutReplayResponse(boundOrder, false, idempotencyKey);
    }

    return checkoutReplayResponse(boundOrder, false, idempotencyKey);
  } catch (err) {
    console.error("[API /checkout]", err);
    // Bestand nur freigeben, wenn kein Provider-Vorgang begonnen hat oder eine
    // bekannte Stripe-Session zuvor nachweislich erfolgreich expired wurde.
    if (createdOrderId && rollbackIdempotencyKey) {
      let darfStornieren = !providerCreationStarted;
      if (providerCreationStarted && createdStripeSessionId) {
        try {
          await getStripeServer().checkout.sessions.expire(createdStripeSessionId);
          darfStornieren = true;
        } catch (expireErr) {
          console.error(
            "[API /checkout] Stripe-Session konnte nicht sicher expired werden; Order bleibt pending:",
            expireErr,
          );
        }
      }
      if (darfStornieren) {
        await orderPendingCancelnUndIdempotencyFreigeben(
          createdOrderId,
          rollbackIdempotencyKey,
          "Checkout abgebrochen (Fehler nach Order-Anlage)",
        ).catch(e => console.error("[API /checkout] Rollback fehlgeschlagen:", e));
      }
    }
    if (err instanceof CheckoutIdempotencyConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof InventoryUnavailableError) {
      return inventoryConflict(err.message);
    }
    const msg = err instanceof Error ? err.message : "Checkout-Fehler";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function checkoutReplayResponse(
  order: Order,
  picker: boolean,
  idempotencyKey: string,
): Promise<NextResponse> {
  const decision = checkoutReplayDecision(order, picker);

  if (decision === "retry") {
    if (order.status === "cancelled") {
      await orderCheckoutIdempotencyFreigeben(order.id, idempotencyKey);
      return NextResponse.json({
        error: "Der vorige Checkout-Versuch wurde abgebrochen. Bitte erneut versuchen.",
        order_id: order.id,
        retry_same_attempt: true,
      }, { status: 409 });
    }
    return NextResponse.json({
      error: "Dieser Checkout ist bereits abgeschlossen. Bitte einen neuen Versuch starten.",
      order_id: order.id,
      retry_with_new_attempt: true,
    }, { status: 409 });
  }

  if (decision === "picker" || decision === "success") {
    await grantCheckoutAccess(order);
    return NextResponse.json({
      ok: true,
      replayed: true,
      order_id: order.id,
      redirect_to: decision === "success"
        ? `/checkout/erfolg/${order.id}`
        : `/checkout/zahlung?order=${order.id}`,
    });
  }

  if (decision === "stripe" && order.stripe_session_id && stripeKonfiguriert()) {
    const session = await getStripeServer().checkout.sessions.retrieve(order.stripe_session_id);
    const providerDecision = stripeSessionDecision(session);
    if (providerDecision === "open") {
      return NextResponse.json({
        ok: true,
        replayed: true,
        order_id: order.id,
        checkout_url: session.url,
      });
    }
    if (providerDecision === "expired") {
      const released = await orderPendingCancelnUndIdempotencyFreigeben(
        order.id,
        idempotencyKey,
        "Stripe-Session ist bestätigt abgelaufen",
      );
      if (released) {
        return NextResponse.json({
          error: "Die Zahlungssitzung ist abgelaufen. Bitte erneut versuchen.",
          order_id: order.id,
          retry_same_attempt: true,
        }, { status: 409 });
      }
    }
    return NextResponse.json({
      error: providerDecision === "complete"
        ? "Zahlung abgeschlossen; Bestätigung wird verarbeitet"
        : "Stripe-Session ist nicht weiterleitbar",
      order_id: order.id,
      retry_after: 2,
    }, { status: 409 });
  }

  if (decision === "processing" && !picker && stripeKonfiguriert()) {
    return resumeDirectStripeCheckout(order, idempotencyKey);
  }

  return NextResponse.json({
    error: "Checkout wird bereits verarbeitet",
    order_id: order.id,
    retry_after: 2,
  }, { status: 409 });
}

async function resumeDirectStripeCheckout(
  order: Order,
  idempotencyKey: string,
): Promise<NextResponse> {
  if (!(await orderPaymentMethodClaimen(order.id, "stripe_card"))) {
    return NextResponse.json(
      { error: "Für diese Bestellung wurde bereits eine andere Zahlungsart gewählt" },
      { status: 409 },
    );
  }

  const claimedOrder = await orderById(order.id);
  if (!claimedOrder || claimedOrder.status !== "pending") {
    return NextResponse.json({ error: "Bestellung ist nicht mehr zahlbar" }, { status: 409 });
  }

  const stripe = getStripeServer();
  const baseUrl = getSiteUrl();
  const currency = parseCheckoutCurrency(claimedOrder.waehrung);
  if (!currency) {
    return NextResponse.json(
      { error: "Bestellung besitzt eine nicht unterstützte Währung" },
      { status: 500 },
    );
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card", "paypal", "sepa_debit"],
    line_items: [{
      price_data: {
        currency: currency.toLowerCase(),
        unit_amount: claimedOrder.total_cents,
        product_data: {
          name: `Bestellung GDT-${claimedOrder.order_number}`,
          metadata: { order_id: claimedOrder.id },
        },
      },
      quantity: 1,
    }],
    customer_email: claimedOrder.customer_email,
    success_url: `${baseUrl}/checkout/erfolg/${claimedOrder.id}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/warenkorb?canceled=true`,
    metadata: {
      order_id: claimedOrder.id,
      customer_id: claimedOrder.customer_id ?? "",
    },
    payment_intent_data: {
      metadata: { order_id: claimedOrder.id },
    },
    shipping_address_collection: {
      allowed_countries: ["DE", "AT", "CH", "NL", "BE", "FR", "IT", "ES", "PL"],
    },
    automatic_tax: { enabled: false },
    locale: "de",
  }, { idempotencyKey: stripeCheckoutIdempotencyKey(order.id) });

  const bound = await orderStripeSessionVerknuepfenWennFrei(order.id, session.id);
  if (!bound) {
    return NextResponse.json({
      error: "Order besitzt bereits eine andere Stripe-Session",
      order_id: order.id,
    }, { status: 409 });
  }
  return checkoutReplayResponse(bound, false, idempotencyKey);
}

async function grantCheckoutAccess(order: Order): Promise<void> {
  if (!order.checkout_token) return;
  const { setCheckoutAccessCookie } = await import("@/lib/checkout/access");
  await setCheckoutAccessCookie(order.id, order.checkout_token);
}
