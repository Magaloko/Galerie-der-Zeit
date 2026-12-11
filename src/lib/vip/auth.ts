import { query } from "@/lib/db";
import { getWebAppSession } from "@/lib/telegram/webapp-session";

export async function requireVipAdmin(): Promise<{ id: string } | null> {
  try {
    const session = await getWebAppSession();
    if (session?.role !== "admin" || session.tgId == null) return null;
    const result = await query<{ id: string }>(
      `SELECT id FROM sebo.benutzer
       WHERE id = $1 AND telegram_chat_id = $2 AND aktiv = true
         AND rolle IN ('admin', 'superadmin') LIMIT 1`,
      [session.subjectId, session.tgId],
    );
    return result.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function requireVipCustomer(): Promise<{ id: string; tgId: number } | null> {
  try {
    const session = await getWebAppSession();
    if (session?.role !== "customer" || session.tgId == null) return null;
    const result = await query<{ id: string }>(
      `SELECT c.id FROM sebo.customers c
       JOIN sebo.vip_memberships m ON m.customer_id = c.id
       WHERE c.id = $1 AND c.telegram_chat_id = $2
         AND m.revoked_at IS NULL LIMIT 1`,
      [session.subjectId, session.tgId],
    );
    return result.rows[0] ? { id: result.rows[0].id, tgId: session.tgId } : null;
  } catch {
    return null;
  }
}
