import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth/config";

export const dynamic = "force-dynamic";

/**
 * Test-Endpunkt: Prüft Loyalty-Tabellen und zeigt Statistiken
 * Nur für Entwicklung/Test - sollte nach erfolgreichem Test entfernt werden
 */
export async function GET() {
  if (!(await requireAdminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    // 1. Prüfe ob loyalty_settings existiert und Daten hat
    const settings = await query(
      "SELECT * FROM sebo.loyalty_settings ORDER BY key"
    );

    // 2. Prüfe loyalty_points_history
    const historyCount = await query<{ count: string }>(
      "SELECT COUNT(*) as count FROM sebo.loyalty_points_history"
    );

    // 3. Prüfe Kunden mit Loyalty-Daten
    const customersWithLoyalty = await query<{ total: string; with_points: string; with_level: string }>(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN loyalty_points > 0 THEN 1 END) as with_points,
        COUNT(CASE WHEN loyalty_level IS NOT NULL THEN 1 END) as with_level
      FROM sebo.customers
      WHERE loyalty_points > 0 OR loyalty_level IS NOT NULL
    `);

    // 4. Prüfe pending_loyalty_points in orders
    const ordersWithPending = await query<{ count: string }>(`
      SELECT COUNT(*) as count 
      FROM sebo.orders 
      WHERE pending_loyalty_points > 0
    `);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      tables: {
        loyalty_settings: {
          exists: true,
          count: settings.rows.length,
          sample: settings.rows.slice(0, 5),
        },
        loyalty_points_history: {
          exists: true,
          count: parseInt(historyCount.rows[0].count),
        },
        customers_with_loyalty: {
          total: parseInt(customersWithLoyalty.rows[0].total),
          with_points: parseInt(customersWithLoyalty.rows[0].with_points),
          with_level: parseInt(customersWithLoyalty.rows[0].with_level),
        },
        orders_with_pending_points: {
          count: parseInt(ordersWithPending.rows[0].count),
        },
      },
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        success: false,
        error,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
