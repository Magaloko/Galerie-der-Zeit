import { query } from "./index";

export interface SalesChannel {
  id: string;
  name: string;
  handle: string;
  beschreibung: string | null;
  aktiv: boolean;
  is_default: boolean;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  produkt_count?: number;
}

export interface PriceList {
  id: string;
  name: string;
  handle: string;
  beschreibung: string | null;
  typ: "sale" | "override" | "b2b" | "campaign";
  waehrung: string;
  starts_at: string | null;
  ends_at: string | null;
  aktiv: boolean;
  customer_group: string | null;
  sales_channel_id: string | null;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  price_count?: number;
  variant_price_count?: number;
  channel_name?: string | null;
}

export interface VariantPriceListPrice {
  id: string;
  price_list_id: string;
  price_list_name: string;
  price_list_currency: string;
  variant_id: string;
  variant_title: string;
  sku: string | null;
  produkt_id: string;
  produkt_name: string;
  amount_cents: number;
  min_quantity: number | null;
  max_quantity: number | null;
  aktualisiert_am: string;
}

export interface PromotionCampaign {
  id: string;
  name: string;
  handle: string;
  beschreibung: string | null;
  starts_at: string | null;
  ends_at: string | null;
  budget_cents: number | null;
  waehrung: string;
  aktiv: boolean;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  coupon_count?: number;
  usage_count?: number;
}

export interface DeliveryProfile {
  id: string;
  name: string;
  handle: string;
  beschreibung: string | null;
  typ: "shipping" | "pickup" | "digital" | "custom";
  provider: string;
  fulfillment_provider: string | null;
  service_level: string | null;
  requires_tracking: boolean;
  aktiv: boolean;
  is_default: boolean;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  shipping_option_count?: number;
}

export interface ShippingOption {
  id: string;
  delivery_profile_id: string | null;
  delivery_profile_name?: string | null;
  name: string;
  handle: string;
  beschreibung: string | null;
  preis_cents: number;
  waehrung: string;
  land: string | null;
  region: string | null;
  provider: string;
  fulfillment_provider: string | null;
  service_level: string | null;
  requires_tracking: boolean;
  aktiv: boolean;
  min_total_cents: number | null;
  max_total_cents: number | null;
  sales_channel_id: string | null;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  channel_name?: string | null;
}

export interface TaxRegion {
  id: string;
  name: string;
  handle: string;
  country_code: string | null;
  region_code: string | null;
  default_rate: number;
  waehrung: string;
  aktiv: boolean;
  is_default: boolean;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  order_tax_line_count?: number;
}

export interface PaymentProviderConfig {
  id: string;
  provider: string;
  display_name: string;
  typ: "manual" | "card" | "wallet" | "bank_transfer" | "local" | "other";
  waehrung: string;
  aktiv: boolean;
  capture_mode: "manual" | "automatic";
  refund_mode: "manual" | "automatic" | "unsupported";
  requires_reference: boolean;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  event_count?: number;
}

export interface CommerceFoundationSetting {
  key: string;
  value: string;
  scope: string;
  beschreibung: string | null;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface CommerceFoundationReadiness {
  website_channel: boolean;
  admin_channel: boolean;
  default_stock_location: boolean;
  default_delivery_profile: boolean;
  default_shipping_option: boolean;
  default_tax_region: boolean;
  payment_provider_configs: number;
  settings: number;
}

export interface CommerceSummary {
  sales_channels: number;
  active_sales_channels: number;
  price_lists: number;
  active_price_lists: number;
  price_overrides: number;
  promotion_campaigns: number;
  active_promotion_campaigns: number;
  shipping_options: number;
  active_shipping_options: number;
  delivery_profiles: number;
  active_delivery_profiles: number;
  website_products: number;
}

export async function medusaCommerceSummary(): Promise<CommerceSummary> {
  const r = await query<CommerceSummary>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.sales_channels) AS sales_channels,
      (SELECT COUNT(*)::int FROM sebo.sales_channels WHERE aktiv = true) AS active_sales_channels,
      (SELECT COUNT(*)::int FROM sebo.price_lists) AS price_lists,
      (SELECT COUNT(*)::int FROM sebo.price_lists WHERE aktiv = true) AS active_price_lists,
      (SELECT COUNT(*)::int FROM sebo.product_price_list_prices) +
        (SELECT COUNT(*)::int FROM sebo.product_variant_price_list_prices) AS price_overrides,
      (SELECT COUNT(*)::int FROM sebo.promotion_campaigns) AS promotion_campaigns,
      (SELECT COUNT(*)::int FROM sebo.promotion_campaigns WHERE aktiv = true) AS active_promotion_campaigns,
      (SELECT COUNT(*)::int FROM sebo.shipping_options) AS shipping_options,
      (SELECT COUNT(*)::int FROM sebo.shipping_options WHERE aktiv = true) AS active_shipping_options,
      (SELECT COUNT(*)::int FROM sebo.delivery_profiles) AS delivery_profiles,
      (SELECT COUNT(*)::int FROM sebo.delivery_profiles WHERE aktiv = true) AS active_delivery_profiles,
      (SELECT COUNT(*)::int FROM sebo.product_sales_channels psc JOIN sebo.sales_channels sc ON sc.id = psc.sales_channel_id WHERE sc.handle = 'website') AS website_products
  `);
  return r.rows[0] ?? {
    sales_channels: 0,
    active_sales_channels: 0,
    price_lists: 0,
    active_price_lists: 0,
    price_overrides: 0,
    promotion_campaigns: 0,
    active_promotion_campaigns: 0,
    shipping_options: 0,
    active_shipping_options: 0,
    delivery_profiles: 0,
    active_delivery_profiles: 0,
    website_products: 0,
  };
}

export async function salesChannelsListe(): Promise<SalesChannel[]> {
  const r = await query<SalesChannel>(`
    SELECT sc.*,
      COUNT(psc.produkt_id)::int AS produkt_count
    FROM sebo.sales_channels sc
    LEFT JOIN sebo.product_sales_channels psc ON psc.sales_channel_id = sc.id
    GROUP BY sc.id
    ORDER BY sc.is_default DESC, sc.name ASC
  `);
  return r.rows;
}

export async function priceListsListe(): Promise<PriceList[]> {
  const r = await query<PriceList>(`
    SELECT pl.*,
      sc.name AS channel_name,
      COUNT(DISTINCT pp.id)::int AS price_count,
      COUNT(DISTINCT vp.id)::int AS variant_price_count
    FROM sebo.price_lists pl
    LEFT JOIN sebo.sales_channels sc ON sc.id = pl.sales_channel_id
    LEFT JOIN sebo.product_price_list_prices pp ON pp.price_list_id = pl.id
    LEFT JOIN sebo.product_variant_price_list_prices vp ON vp.price_list_id = pl.id
    GROUP BY pl.id, sc.name
    ORDER BY pl.aktiv DESC, pl.erstellt_am DESC
  `);
  return r.rows;
}

export async function promotionCampaignsListe(): Promise<PromotionCampaign[]> {
  const r = await query<PromotionCampaign>(`
    SELECT pc.*,
      COUNT(c.id)::int AS coupon_count,
      COALESCE(SUM(c.nutzungen_aktuell), 0)::int AS usage_count
    FROM sebo.promotion_campaigns pc
    LEFT JOIN sebo.coupons c ON c.campaign_id = pc.id
    GROUP BY pc.id
    ORDER BY pc.aktiv DESC, pc.erstellt_am DESC
  `);
  return r.rows;
}

export async function promotionCampaignErstellen(input: {
  name: string;
  handle: string;
  beschreibung?: string;
  budget_cents?: number | null;
  waehrung: string;
}): Promise<PromotionCampaign> {
  const r = await query<PromotionCampaign>(
    `INSERT INTO sebo.promotion_campaigns (name, handle, beschreibung, budget_cents, waehrung, metadata)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb)
     RETURNING *`,
    [
      input.name,
      slugHandle(input.handle),
      input.beschreibung ?? null,
      input.budget_cents ?? null,
      normalizeCurrency(input.waehrung),
      JSON.stringify({ source: "admin" }),
    ]
  );
  return r.rows[0];
}

export async function deliveryProfilesListe(): Promise<DeliveryProfile[]> {
  const r = await query<DeliveryProfile>(`
    SELECT dp.*, COUNT(so.id)::int AS shipping_option_count
    FROM sebo.delivery_profiles dp
    LEFT JOIN sebo.shipping_options so ON so.delivery_profile_id = dp.id
    GROUP BY dp.id
    ORDER BY dp.is_default DESC, dp.aktiv DESC, dp.name ASC
  `);
  return r.rows;
}

export async function shippingOptionsListe(): Promise<ShippingOption[]> {
  const r = await query<ShippingOption>(`
    SELECT so.*, sc.name AS channel_name, dp.name AS delivery_profile_name
    FROM sebo.shipping_options so
    LEFT JOIN sebo.sales_channels sc ON sc.id = so.sales_channel_id
    LEFT JOIN sebo.delivery_profiles dp ON dp.id = so.delivery_profile_id
    ORDER BY so.aktiv DESC, so.land ASC NULLS LAST, so.name ASC
  `);
  return r.rows;
}

export async function taxRegionsListe(): Promise<TaxRegion[]> {
  const r = await query<TaxRegion>(`
    SELECT tr.*, tr.default_rate::float AS default_rate,
           COUNT(otl.id)::int AS order_tax_line_count
    FROM sebo.tax_regions tr
    LEFT JOIN sebo.order_tax_lines otl ON otl.tax_region_id = tr.id
    GROUP BY tr.id
    ORDER BY tr.is_default DESC, tr.aktiv DESC, tr.country_code ASC NULLS LAST, tr.name ASC
  `);
  return r.rows;
}

export async function paymentProviderConfigsListe(): Promise<PaymentProviderConfig[]> {
  const r = await query<PaymentProviderConfig>(`
    SELECT ppc.*, COUNT(ppr.id)::int AS event_count
    FROM sebo.payment_provider_configs ppc
    LEFT JOIN sebo.payment_provider_records ppr ON ppr.provider = ppc.provider
    GROUP BY ppc.id
    ORDER BY ppc.aktiv DESC, ppc.provider ASC
  `);
  return r.rows;
}

export async function commerceFoundationSettingsListe(): Promise<CommerceFoundationSetting[]> {
  const r = await query<CommerceFoundationSetting>(`
    SELECT * FROM sebo.commerce_foundation_settings
    ORDER BY scope ASC, key ASC
  `);
  return r.rows;
}

export async function commerceFoundationReadiness(): Promise<CommerceFoundationReadiness> {
  const r = await query<CommerceFoundationReadiness>(`
    SELECT
      EXISTS(SELECT 1 FROM sebo.sales_channels WHERE handle = 'website' AND aktiv = true) AS website_channel,
      EXISTS(SELECT 1 FROM sebo.sales_channels WHERE handle = 'admin' AND aktiv = true) AS admin_channel,
      EXISTS(SELECT 1 FROM sebo.stock_locations WHERE is_default = true AND aktiv = true) AS default_stock_location,
      EXISTS(SELECT 1 FROM sebo.delivery_profiles WHERE is_default = true AND aktiv = true) AS default_delivery_profile,
      EXISTS(SELECT 1 FROM sebo.shipping_options WHERE aktiv = true) AS default_shipping_option,
      EXISTS(SELECT 1 FROM sebo.tax_regions WHERE is_default = true AND aktiv = true) AS default_tax_region,
      (SELECT COUNT(*)::int FROM sebo.payment_provider_configs WHERE aktiv = true) AS payment_provider_configs,
      (SELECT COUNT(*)::int FROM sebo.commerce_foundation_settings) AS settings
  `);
  return r.rows[0] ?? {
    website_channel: false,
    admin_channel: false,
    default_stock_location: false,
    default_delivery_profile: false,
    default_shipping_option: false,
    default_tax_region: false,
    payment_provider_configs: 0,
    settings: 0,
  };
}

export async function commerceFoundationSeed(): Promise<{ inserted: number; updated: number }> {
  const r = await query<{ inserted: number; updated: number }>(`
    WITH stock AS (
      INSERT INTO sebo.stock_locations (name, code, address, is_default, aktiv)
      SELECT 'Main Warehouse', 'MAIN', '{"country":"KZ","city":"Almaty"}'::jsonb,
             NOT EXISTS (SELECT 1 FROM sebo.stock_locations WHERE is_default = true), true
      ON CONFLICT (code) DO UPDATE SET aktiv = true, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), website_channel AS (
      INSERT INTO sebo.sales_channels (name, handle, beschreibung, is_default, aktiv, metadata)
      VALUES ('Website', 'website', 'Default website storefront', true, true, '{"source":"foundation_seed"}'::jsonb)
      ON CONFLICT (handle) DO UPDATE SET aktiv = true, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), admin_channel AS (
      INSERT INTO sebo.sales_channels (name, handle, beschreibung, aktiv, metadata)
      VALUES ('Admin', 'admin', 'Manual admin orders', true, '{"source":"foundation_seed"}'::jsonb)
      ON CONFLICT (handle) DO UPDATE SET aktiv = true, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), telegram_channel AS (
      INSERT INTO sebo.sales_channels (name, handle, beschreibung, aktiv, metadata)
      VALUES ('Telegram', 'telegram', 'Telegram mini app / bot orders', true, '{"source":"foundation_seed"}'::jsonb)
      ON CONFLICT (handle) DO UPDATE SET aktiv = true, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), profile AS (
      INSERT INTO sebo.delivery_profiles (name, handle, beschreibung, typ, provider, is_default, aktiv, metadata)
      SELECT 'Default Shipping', 'default-shipping', 'Default physical goods shipping profile', 'shipping', 'manual',
             NOT EXISTS (SELECT 1 FROM sebo.delivery_profiles WHERE is_default = true), true, '{"source":"foundation_seed"}'::jsonb
      ON CONFLICT (handle) DO UPDATE SET aktiv = true, is_default = COALESCE(sebo.delivery_profiles.is_default, true), aktualisiert_am = now()
      RETURNING id, xmax = 0 AS inserted
    ), shipping AS (
      INSERT INTO sebo.shipping_options (name, handle, beschreibung, preis_cents, waehrung, land, provider, fulfillment_provider, service_level, requires_tracking, delivery_profile_id, metadata)
      SELECT 'Standard Kazakhstan', 'standard-kz', 'Default KZ standard shipping', 0, 'KZT', 'KZ', 'manual', 'manual', 'standard', false, p.id, '{"source":"foundation_seed"}'::jsonb
      FROM profile p
      ON CONFLICT (handle) DO UPDATE SET aktiv = true, delivery_profile_id = COALESCE(sebo.shipping_options.delivery_profile_id, EXCLUDED.delivery_profile_id), aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), tax AS (
      INSERT INTO sebo.tax_regions (name, handle, country_code, default_rate, waehrung, is_default, aktiv, metadata)
      VALUES ('Kazakhstan VAT', 'kz-vat', 'KZ', 12.00, 'KZT', true, true, '{"source":"foundation_seed"}'::jsonb)
      ON CONFLICT (handle) DO UPDATE SET aktiv = true, is_default = true, default_rate = 12.00, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), providers AS (
      INSERT INTO sebo.payment_provider_configs (provider, display_name, typ, waehrung, aktiv, capture_mode, refund_mode, requires_reference, metadata)
      VALUES
        ('manual', 'Manual / Vor Ort', 'manual', 'KZT', true, 'manual', 'manual', false, '{"source":"foundation_seed"}'::jsonb),
        ('stripe', 'Stripe', 'card', 'KZT', true, 'automatic', 'manual', true, '{"source":"foundation_seed"}'::jsonb),
        ('telegram', 'Telegram Payments', 'wallet', 'KZT', true, 'automatic', 'manual', true, '{"source":"foundation_seed"}'::jsonb),
        ('kaspi', 'Kaspi.kz', 'local', 'KZT', true, 'automatic', 'manual', true, '{"source":"foundation_seed"}'::jsonb),
        ('bank_transfer', 'Bank Transfer', 'bank_transfer', 'KZT', true, 'manual', 'manual', true, '{"source":"foundation_seed"}'::jsonb)
      ON CONFLICT (provider) DO UPDATE SET aktiv = true, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), settings AS (
      INSERT INTO sebo.commerce_foundation_settings (key, value, scope, beschreibung, metadata)
      VALUES
        ('default_sales_channel_handle', 'website', 'checkout', 'Default Sales Channel handle for website checkout', '{"source":"foundation_seed"}'::jsonb),
        ('default_stock_location_code', 'gdt-main', 'inventory', 'Default Stock Location code', '{"source":"foundation_seed"}'::jsonb),
        ('default_delivery_profile_handle', 'default-shipping', 'shipping', 'Default Delivery Profile handle', '{"source":"foundation_seed"}'::jsonb),
        ('default_tax_region_handle', 'kz-vat', 'tax', 'Default Tax Region handle', '{"source":"foundation_seed"}'::jsonb),
        ('default_payment_provider', 'manual', 'payment', 'Default manual payment provider', '{"source":"foundation_seed"}'::jsonb)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, aktualisiert_am = now()
      RETURNING xmax = 0 AS inserted
    ), all_flags AS (
      SELECT inserted FROM stock UNION ALL
      SELECT inserted FROM website_channel UNION ALL
      SELECT inserted FROM admin_channel UNION ALL
      SELECT inserted FROM telegram_channel UNION ALL
      SELECT inserted FROM profile UNION ALL
      SELECT inserted FROM shipping UNION ALL
      SELECT inserted FROM tax UNION ALL
      SELECT inserted FROM providers UNION ALL
      SELECT inserted FROM settings
    )
    SELECT COUNT(*) FILTER (WHERE inserted)::int AS inserted,
           COUNT(*) FILTER (WHERE NOT inserted)::int AS updated
    FROM all_flags
  `);
  return r.rows[0] ?? { inserted: 0, updated: 0 };
}

export async function salesChannelErstellen(input: {
  name: string;
  handle: string;
  beschreibung?: string;
  aktiv?: boolean;
}): Promise<SalesChannel> {
  const r = await query<SalesChannel>(
    `INSERT INTO sebo.sales_channels (name, handle, beschreibung, aktiv, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     RETURNING *`,
    [input.name, slugHandle(input.handle), input.beschreibung ?? null, input.aktiv ?? true, JSON.stringify({ source: "admin" })]
  );
  return r.rows[0];
}

export async function priceListErstellen(input: {
  name: string;
  handle: string;
  beschreibung?: string;
  typ: PriceList["typ"];
  waehrung: string;
  starts_at?: string | null;
  ends_at?: string | null;
  customer_group?: string | null;
  sales_channel_id?: string | null;
}): Promise<PriceList> {
  const r = await query<PriceList>(
    `INSERT INTO sebo.price_lists
       (name, handle, beschreibung, typ, waehrung, starts_at, ends_at, customer_group, sales_channel_id, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
     RETURNING *`,
    [
      input.name,
      slugHandle(input.handle),
      input.beschreibung ?? null,
      input.typ,
      normalizeCurrency(input.waehrung),
      input.starts_at || null,
      input.ends_at || null,
      input.customer_group || null,
      input.sales_channel_id || null,
      JSON.stringify({ source: "admin" }),
    ]
  );
  return r.rows[0];
}

export async function deliveryProfileErstellen(input: {
  name: string;
  handle: string;
  beschreibung?: string;
  typ?: DeliveryProfile["typ"];
  provider?: string;
}): Promise<DeliveryProfile> {
  const r = await query<DeliveryProfile>(
    `INSERT INTO sebo.delivery_profiles (name, handle, beschreibung, typ, provider, metadata)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb)
     RETURNING *`,
    [
      input.name,
      slugHandle(input.handle),
      input.beschreibung ?? null,
      input.typ ?? "shipping",
      input.provider?.trim() || "manual",
      JSON.stringify({ source: "admin" }),
    ],
  );
  return r.rows[0];
}

export async function shippingOptionErstellen(input: {
  name: string;
  handle: string;
  beschreibung?: string;
  preis_cents: number;
  waehrung: string;
  land?: string | null;
  provider?: string;
  fulfillment_provider?: string | null;
  service_level?: string | null;
  requires_tracking?: boolean;
  delivery_profile_id?: string | null;
  sales_channel_id?: string | null;
}): Promise<ShippingOption> {
  const r = await query<ShippingOption>(
    `INSERT INTO sebo.shipping_options
       (name, handle, beschreibung, preis_cents, waehrung, land, provider, fulfillment_provider, service_level, requires_tracking, delivery_profile_id, sales_channel_id, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)
     RETURNING *`,
    [
      input.name,
      slugHandle(input.handle),
      input.beschreibung ?? null,
      Math.max(0, Math.round(input.preis_cents)),
      normalizeCurrency(input.waehrung),
      input.land?.toUpperCase() || null,
      input.provider || "manual",
      input.fulfillment_provider?.trim() || input.provider || "manual",
      input.service_level?.trim() || slugHandle(input.handle),
      input.requires_tracking ?? false,
      input.delivery_profile_id || null,
      input.sales_channel_id || null,
      JSON.stringify({ source: "admin" }),
    ]
  );
  return r.rows[0];
}

export async function variantPriceListPricesListe(limit = 50): Promise<VariantPriceListPrice[]> {
  const r = await query<VariantPriceListPrice>(
    `SELECT vp.id, vp.price_list_id, pl.name AS price_list_name, pl.waehrung AS price_list_currency,
            vp.variant_id, pv.title AS variant_title, pv.sku,
            p.id AS produkt_id, p.name AS produkt_name,
            vp.amount_cents, vp.min_quantity, vp.max_quantity, vp.aktualisiert_am::text
     FROM sebo.product_variant_price_list_prices vp
     JOIN sebo.price_lists pl ON pl.id = vp.price_list_id
     JOIN sebo.product_variants pv ON pv.id = vp.variant_id
     JOIN sebo.produkte p ON p.id = pv.produkt_id
     ORDER BY vp.aktualisiert_am DESC
     LIMIT $1`,
    [limit],
  );
  return r.rows;
}

export async function variantPriceListPreisUpsert(input: {
  price_list_id: string;
  variant_id: string;
  amount_cents: number;
  min_quantity?: number | null;
  max_quantity?: number | null;
}): Promise<VariantPriceListPrice> {
  const r = await query<VariantPriceListPrice>(
    `WITH updated AS (
       UPDATE sebo.product_variant_price_list_prices
       SET amount_cents = $3, metadata = $6::jsonb, aktualisiert_am = now()
       WHERE price_list_id = $1::uuid
         AND variant_id = $2::uuid
         AND min_quantity IS NOT DISTINCT FROM $4::int
         AND max_quantity IS NOT DISTINCT FROM $5::int
       RETURNING *
     ), inserted AS (
       INSERT INTO sebo.product_variant_price_list_prices
         (price_list_id, variant_id, amount_cents, min_quantity, max_quantity, metadata)
       SELECT $1::uuid,$2::uuid,$3,$4::int,$5::int,$6::jsonb
       WHERE NOT EXISTS (SELECT 1 FROM updated)
       RETURNING *
     )
     SELECT id, price_list_id, ''::text AS price_list_name, ''::text AS price_list_currency,
            variant_id, ''::text AS variant_title, NULL::text AS sku,
            NULL::uuid AS produkt_id, ''::text AS produkt_name,
            amount_cents, min_quantity, max_quantity, aktualisiert_am::text
     FROM updated
     UNION ALL
     SELECT id, price_list_id, ''::text AS price_list_name, ''::text AS price_list_currency,
            variant_id, ''::text AS variant_title, NULL::text AS sku,
            NULL::uuid AS produkt_id, ''::text AS produkt_name,
            amount_cents, min_quantity, max_quantity, aktualisiert_am::text
     FROM inserted
     LIMIT 1`,
    [
      input.price_list_id,
      input.variant_id,
      Math.max(0, Math.round(input.amount_cents)),
      input.min_quantity ?? null,
      input.max_quantity ?? null,
      JSON.stringify({ source: "admin" }),
    ],
  );
  return r.rows[0];
}

export interface CheckoutCommerceContext {
  sales_channel_id: string | null;
  sales_channel_handle: string;
  price_list_id: string | null;
  shipping_option_id: string | null;
  shipping_option_name: string | null;
  delivery_profile_id: string | null;
  delivery_profile_name: string | null;
  fulfillment_provider: string | null;
  service_level: string | null;
  requires_tracking: boolean;
  versand_cents: number;
  price_overrides: Map<string, number>;
  variant_price_overrides: Map<string, number>;
  unavailable_product_ids: Set<string>;
}

export async function checkoutCommerceContext(input: {
  sales_channel_handle?: string;
  shipping_option_id?: string | null;
  currency: string;
  subtotal_cents: number;
  customer_type: string;
  liefer_land?: string | null;
  produkt_ids: string[];
  variant_ids?: string[];
}): Promise<CheckoutCommerceContext> {
  const handle = slugHandle(input.sales_channel_handle || "website");
  const channelRes = await query<SalesChannel>(
    `SELECT * FROM sebo.sales_channels
     WHERE aktiv = true AND (handle = $1 OR ($2 = 'website' AND is_default = true))
     ORDER BY CASE WHEN handle = $1 THEN 0 ELSE 1 END
     LIMIT 1`,
    [handle, handle],
  );
  const channel = channelRes.rows[0] ?? null;

  const priceRows = await query<{ produkt_id: string; amount_cents: number; price_list_id: string; priority: number }>(
    `SELECT DISTINCT ON (pp.produkt_id)
        pp.produkt_id, pp.amount_cents, pl.id AS price_list_id,
        CASE pl.typ WHEN 'override' THEN 0 WHEN 'b2b' THEN 1 WHEN 'campaign' THEN 2 ELSE 3 END AS priority
     FROM sebo.product_price_list_prices pp
     JOIN sebo.price_lists pl ON pl.id = pp.price_list_id
     WHERE pp.produkt_id = ANY($1::uuid[])
       AND pl.aktiv = true
       AND pl.waehrung = $2
       AND (pl.starts_at IS NULL OR pl.starts_at <= now())
       AND (pl.ends_at IS NULL OR pl.ends_at >= now())
       AND (pl.sales_channel_id IS NULL OR pl.sales_channel_id = $3::uuid)
       AND (pl.customer_group IS NULL OR pl.customer_group = $4)
       AND (pp.min_quantity IS NULL OR pp.min_quantity <= 1)
       AND (pp.max_quantity IS NULL OR pp.max_quantity >= 1)
     ORDER BY pp.produkt_id, priority ASC, pp.amount_cents ASC`,
    [input.produkt_ids, normalizeCurrency(input.currency), channel?.id ?? null, input.customer_type],
  );
  const priceOverrides = new Map(priceRows.rows.map(row => [row.produkt_id, row.amount_cents]));

  const variantIds = input.variant_ids?.filter(Boolean) ?? [];
  const variantPriceRows = variantIds.length > 0
    ? await query<{ variant_id: string; amount_cents: number; price_list_id: string; priority: number }>(
      `SELECT DISTINCT ON (vp.variant_id)
          vp.variant_id, vp.amount_cents, pl.id AS price_list_id,
          CASE pl.typ WHEN 'override' THEN 0 WHEN 'b2b' THEN 1 WHEN 'campaign' THEN 2 ELSE 3 END AS priority
       FROM sebo.product_variant_price_list_prices vp
       JOIN sebo.price_lists pl ON pl.id = vp.price_list_id
       WHERE vp.variant_id = ANY($1::uuid[])
         AND pl.aktiv = true
         AND pl.waehrung = $2
         AND (pl.starts_at IS NULL OR pl.starts_at <= now())
         AND (pl.ends_at IS NULL OR pl.ends_at >= now())
         AND (pl.sales_channel_id IS NULL OR pl.sales_channel_id = $3::uuid)
         AND (pl.customer_group IS NULL OR pl.customer_group = $4)
         AND (vp.min_quantity IS NULL OR vp.min_quantity <= 1)
         AND (vp.max_quantity IS NULL OR vp.max_quantity >= 1)
       ORDER BY vp.variant_id, priority ASC, vp.amount_cents ASC`,
      [variantIds, normalizeCurrency(input.currency), channel?.id ?? null, input.customer_type],
    )
    : { rows: [] as Array<{ variant_id: string; amount_cents: number; price_list_id: string; priority: number }> };
  const variantPriceOverrides = new Map(variantPriceRows.rows.map(row => [row.variant_id, row.amount_cents]));
  const priceListId = variantPriceRows.rows[0]?.price_list_id ?? priceRows.rows[0]?.price_list_id ?? null;

  const availabilityRows = await query<{ produkt_id: string }>(
    `SELECT psc.produkt_id
     FROM sebo.product_sales_channels psc
     WHERE psc.sales_channel_id = $1::uuid
       AND psc.produkt_id = ANY($2::uuid[])`,
    [channel?.id ?? null, input.produkt_ids],
  );
  const availableIds = new Set(availabilityRows.rows.map(row => row.produkt_id));
  const unavailableIds = channel?.id
    ? new Set(input.produkt_ids.filter(id => !availableIds.has(id)))
    : new Set<string>();

  const land = input.liefer_land?.toUpperCase() || null;
  const shippingRows = await query<ShippingOption>(
    `SELECT so.*, sc.name AS channel_name
     FROM sebo.shipping_options so
     LEFT JOIN sebo.sales_channels sc ON sc.id = so.sales_channel_id
     WHERE so.aktiv = true
       AND so.waehrung = $1
       AND (so.sales_channel_id IS NULL OR so.sales_channel_id = $2::uuid)
       AND (so.land IS NULL OR so.land = $3)
       AND (so.min_total_cents IS NULL OR so.min_total_cents <= $4)
       AND (so.max_total_cents IS NULL OR so.max_total_cents >= $4)
       AND ($5::uuid IS NULL OR so.id = $5::uuid)
     ORDER BY CASE WHEN so.id = $5::uuid THEN 0 ELSE 1 END,
              CASE WHEN so.land = $3 THEN 0 ELSE 1 END,
              so.preis_cents ASC, so.name ASC
     LIMIT 1`,
    [normalizeCurrency(input.currency), channel?.id ?? null, land, input.subtotal_cents, input.shipping_option_id ?? null],
  );
  const shipping = shippingRows.rows[0] ?? null;

  return {
    sales_channel_id: channel?.id ?? null,
    sales_channel_handle: channel?.handle ?? handle,
    price_list_id: priceListId,
    shipping_option_id: shipping?.id ?? null,
    shipping_option_name: shipping?.name ?? null,
    delivery_profile_id: shipping?.delivery_profile_id ?? null,
    delivery_profile_name: shipping?.delivery_profile_name ?? null,
    fulfillment_provider: shipping?.fulfillment_provider ?? shipping?.provider ?? null,
    service_level: shipping?.service_level ?? null,
    requires_tracking: shipping?.requires_tracking ?? false,
    versand_cents: shipping?.preis_cents ?? 0,
    price_overrides: priceOverrides,
    variant_price_overrides: variantPriceOverrides,
    unavailable_product_ids: unavailableIds,
  };
}

function slugHandle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || `item-${Date.now()}`;
}

function normalizeCurrency(value: string): string {
  return ["KZT", "EUR", "USD", "RUB"].includes(value) ? value : "KZT";
}
