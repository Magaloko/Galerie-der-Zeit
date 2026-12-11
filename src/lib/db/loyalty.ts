import { query, withTransaction } from "./index";
import type { Customer } from "@/types/commerce";

// ---------------------------------------------------------------------------
// Loyalty-Einstellungen
// ---------------------------------------------------------------------------

export interface LoyaltySettings {
  points_per_euro: number;
  min_points_redeem: number;
  points_value_cents: number;
  silver_threshold: number;
  gold_threshold: number;
  platinum_threshold: number;
  max_redeem_percent: number;
  points_per_eur_cent: number;
  level_silver_threshold: number;
  level_gold_threshold: number;
  level_platinum_threshold: number;
}

const DEFAULT_SETTINGS: LoyaltySettings = {
  points_per_euro: 1,
  min_points_redeem: 100,
  points_value_cents: 100,
  silver_threshold: 0,
  gold_threshold: 500,
  platinum_threshold: 1500,
  max_redeem_percent: 50,
  points_per_eur_cent: 0, // legacy: points_per_euro übersteuert
  level_silver_threshold: 0,
  level_gold_threshold: 500,
  level_platinum_threshold: 1500,
};

export async function loyaltySettingsLaden(): Promise<LoyaltySettings> {
  const r = await query<{ key: string; value: string }>(
    `SELECT key, value FROM sebo.loyalty_settings WHERE key = ANY($1)`,
    [
      [
        "points_per_euro",
        "min_points_redeem",
        "points_value_cents",
        "silver_threshold",
        "gold_threshold",
        "platinum_threshold",
        "max_redeem_percent",
        "points_per_eur_cent",
        "level_silver_threshold",
        "level_gold_threshold",
        "level_platinum_threshold",
      ],
    ]
  );

  const settings = { ...DEFAULT_SETTINGS };
  for (const row of r.rows) {
    const key = row.key as keyof LoyaltySettings;
    settings[key] = Number(row.value);
  }
  return settings;
}

export async function loyaltySettingsSpeichern(
  settings: Partial<LoyaltySettings>,
  adminId?: string
): Promise<void> {
  const entries = Object.entries(settings).filter(
    ([key]) => key in DEFAULT_SETTINGS
  );

  await withTransaction(async (client) => {
    for (const [key, value] of entries) {
      await client.query(
        `INSERT INTO sebo.loyalty_settings (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = $2`,
        [key, String(value)]
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Punkte-Berechnung
// ---------------------------------------------------------------------------

export function loyaltyPunkteFuerBetrag(
  cents: number,
  settings: LoyaltySettings
): number {
  // 1 Punkt = points_value_cents Cent, points_per_euro Punkte pro Euro
  // Vereinfacht: 1 € = 1 Punkt (points_per_euro)
  const euros = cents / 100;
  return Math.floor(euros * settings.points_per_euro);
}

export function loyaltyRabattCentsFuerPunkte(
  points: number,
  settings: LoyaltySettings
): number {
  return points * settings.points_value_cents;
}

export function loyaltyMaxEinloesbarePunkte(
  subtotalCents: number,
  availablePoints: number,
  settings: LoyaltySettings
): number {
  // Max 50% des Subtotals via Punkte
  const maxRabattCents = Math.floor(subtotalCents * 0.5);
  const maxPointsByValue = Math.floor(
    maxRabattCents / settings.points_value_cents
  );
  return Math.min(availablePoints, maxPointsByValue);
}

export function loyaltyLevelBerechnen(
  lifetimePoints: number,
  settings: LoyaltySettings
): Customer["loyalty_level"] {
  if (lifetimePoints >= settings.platinum_threshold) return "platinum";
  if (lifetimePoints >= settings.gold_threshold) return "gold";
  return "silver";
}

// ---------------------------------------------------------------------------
// Punkte-Transaktionen
// ---------------------------------------------------------------------------

export interface LoyaltyHistoryEntry {
  id: string;
  customer_id: string;
  order_id: string | null;
  points_change: number;
  reason: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
}

export class LoyaltyBalanceError extends Error {}

/**
 * Punkte für einen Kauf gutschreiben (idempotent).
 * Verhindert doppelte Gutschrift bei Webhook-Retries.
 */
export async function loyaltyPunkteGutschreiben(opts: {
  customerId: string;
  orderId: string;
  points: number;
  description?: string;
}): Promise<void> {
  const { customerId, orderId, points, description } = opts;
  if (points <= 0) return;

  await withTransaction(async (client) => {
    await client.query(`SELECT id FROM sebo.customers WHERE id = $1 FOR UPDATE`, [customerId]);
    // 1. Prüfen ob für diese Order bereits 'purchase' existiert
    const existing = await client.query(
      `SELECT id FROM sebo.loyalty_points_history
       WHERE customer_id = $1 AND order_id = $2 AND reason = 'purchase'`,
      [customerId, orderId]
    );
    if ((existing.rowCount ?? 0) > 0) return;

    // 2. Historie-Eintrag erstellen (Trigger aktualisiert customer)
    await client.query(
      `INSERT INTO sebo.loyalty_points_history
         (customer_id, order_id, points_change, reason, description)
       VALUES ($1, $2, $3, 'purchase', $4)`,
      [customerId, orderId, points, description ?? null]
    );

    // 3. Order-Record aktualisieren
    await client.query(
      `UPDATE sebo.orders
       SET loyalty_points_earned = $1
       WHERE id = $2`,
      [points, orderId]
    );
    await client.query(
      `UPDATE sebo.customers SET loyalty_points = loyalty_points + $1 WHERE id = $2`,
      [points, customerId],
    );
  });
}

/**
 * Punkte im Checkout einlösen (idempotent, atomic).
 */
export async function loyaltyPunkteEinloesen(opts: {
  customerId: string;
  orderId: string;
  points: number;
  rabattCents: number;
  description?: string;
}): Promise<void> {
  if (opts.points <= 0) return;

  await withTransaction(async (client) => {
    await client.query(`SELECT id FROM sebo.customers WHERE id = $1 FOR UPDATE`, [opts.customerId]);
    // 1. Prüfen ob bereits eingelöst
    const existing = await client.query(
      `SELECT id FROM sebo.loyalty_points_history
       WHERE customer_id = $1 AND order_id = $2 AND reason = 'redeem'`,
      [opts.customerId, opts.orderId]
    );
    if ((existing.rowCount ?? 0) > 0) return;

    // 2. Atomic Abzug (fails wenn nicht genug Punkte)
    const updateRes = await client.query(
      `UPDATE sebo.customers
       SET loyalty_points = loyalty_points - $1,
           aktualisiert_am = now()
       WHERE id = $2 AND loyalty_points >= $1
       RETURNING loyalty_points`,
      [opts.points, opts.customerId]
    );
    if (updateRes.rowCount === 0) {
      throw new Error("Nicht genügend Loyalty-Punkte");
    }

    // 3. Historie-Eintrag (negativ)
    await client.query(
      `INSERT INTO sebo.loyalty_points_history
         (customer_id, order_id, points_change, reason, description)
       VALUES ($1, $2, -($3::integer), 'redeem', $4)`,
      [opts.customerId, opts.orderId, opts.points, opts.description ?? null]
    );

    // 4. Order-Record aktualisieren
    await client.query(
      `UPDATE sebo.orders
       SET loyalty_points_redeemed = $1,
           loyalty_discount_cents = $2
       WHERE id = $3`,
      [opts.points, opts.rabattCents, opts.orderId]
    );
  });
}

/**
 * Punkte manuell addieren/entfernen (Admin).
 */
export async function loyaltyPunkteManuellAnpassen(opts: {
  customerId: string;
  pointsChange: number;
  adminId?: string;
  description?: string;
}): Promise<void> {
  if (opts.pointsChange === 0) return;

  const reason = opts.pointsChange > 0 ? "manual_add" : "manual_remove";

  await withTransaction(async (client) => {
    const customer=(await client.query<{loyalty_points:number}>(
      `SELECT loyalty_points FROM sebo.customers WHERE id=$1 FOR UPDATE`,[opts.customerId],
    )).rows[0];
    if (!customer) throw new LoyaltyBalanceError("Kunde nicht gefunden");
    const reserved=(await client.query<{points:number}>(
      `SELECT COALESCE(SUM(pending_loyalty_points),0)::integer AS points FROM sebo.orders
       WHERE customer_id=$1 AND status NOT IN ('cancelled','refunded') AND loyalty_points_redeemed=0`,
      [opts.customerId],
    )).rows[0].points;
    if (opts.pointsChange < 0 && customer.loyalty_points+opts.pointsChange < reserved) throw new LoyaltyBalanceError("Nicht genügend unreservierte Punkte");
    // Atomic Update
    await client.query(
      `UPDATE sebo.customers
       SET loyalty_points = loyalty_points + $1,
           aktualisiert_am = now()
       WHERE id = $2`,
      [opts.pointsChange, opts.customerId]
    );

    // Historie-Eintrag
    await client.query(
      `INSERT INTO sebo.loyalty_points_history
         (customer_id, points_change, reason, description, created_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        opts.customerId,
        opts.pointsChange,
        reason,
        opts.description ?? null,
        opts.adminId ?? null,
      ]
    );

    // Level neu berechnen (wird sonst nur durch Trigger auf history-Insert gemacht)
    const customerRes = await client.query<{ loyalty_points_lifetime: number }>(
      `SELECT loyalty_points_lifetime FROM sebo.customers WHERE id = $1`,
      [opts.customerId]
    );
    const settings = await loyaltySettingsLaden();
    const newLevel = loyaltyLevelBerechnen(
      customerRes.rows[0]?.loyalty_points_lifetime ?? 0,
      settings
    );
    await client.query(
      `UPDATE sebo.customers SET loyalty_level = $1 WHERE id = $2`,
      [newLevel, opts.customerId]
    );
  });
}

// ---------------------------------------------------------------------------
// Kunden-Abfragen
// ---------------------------------------------------------------------------

export async function loyaltyKundeMitHistory(
  customerId: string
): Promise<{
  customer: Customer | null;
  history: LoyaltyHistoryEntry[];
}> {
  const [customerRes, historyRes] = await Promise.all([
    query<Customer>(
      `SELECT id, loyalty_points, loyalty_level, loyalty_points_lifetime
       FROM sebo.customers WHERE id = $1`,
      [customerId]
    ),
    query<LoyaltyHistoryEntry>(
      `SELECT id, customer_id, order_id, points_change, reason, description, created_by, created_at
       FROM sebo.loyalty_points_history
       WHERE customer_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [customerId]
    ),
  ]);

  return {
    customer: customerRes.rows[0] ?? null,
    history: historyRes.rows,
  };
}

export async function loyaltyAlleKunden(opts?: {
  limit?: number;
  offset?: number;
}): Promise<Customer[]> {
  const r = await query<Customer>(
    `SELECT id, email, vorname, nachname, customer_type,
            loyalty_points, loyalty_level, loyalty_points_lifetime
     FROM sebo.customers
     ORDER BY loyalty_points DESC
     LIMIT $1 OFFSET $2`,
    [opts?.limit ?? 50, opts?.offset ?? 0]
  );
  return r.rows;
}

// ---------------------------------------------------------------------------
// Level-Upgrade (explizit, falls nötig)
// ---------------------------------------------------------------------------

export async function loyaltyLevelUpgradeWennNoetig(
  customerId: string
): Promise<void> {
  const settings = await loyaltySettingsLaden();
  await withTransaction(async (client) => {
    const r = await client.query<{ loyalty_points_lifetime: number }>(
      `SELECT loyalty_points_lifetime FROM sebo.customers WHERE id = $1`,
      [customerId]
    );
    const lifetime = r.rows[0]?.loyalty_points_lifetime ?? 0;
    const newLevel = loyaltyLevelBerechnen(lifetime, settings);

    await client.query(
      `UPDATE sebo.customers
       SET loyalty_level = $1,
           aktualisiert_am = now()
       WHERE id = $2 AND loyalty_level != $1`,
      [newLevel, customerId]
    );
  });
}
