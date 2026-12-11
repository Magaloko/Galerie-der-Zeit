import { withTransaction } from './index';
import { leadKommentarHinzufuegen, type LeadStatus } from './leads';

// Internal workflow only: no Telegram/email send and no new task row.
export async function updateTelegramLead(adminId: string, input: {
  id: string; status: LeadStatus; note: string; claim: boolean;
}) {
  return withTransaction(async client => {
    const saved = await client.query(`UPDATE sebo.leads SET status = $3::varchar,
      zugewiesen_an = CASE WHEN $4 THEN $1::uuid ELSE zugewiesen_an END,
      beantwortet_am = CASE WHEN $3::varchar IN ('beantwortet', 'qualifiziert')
        THEN COALESCE(beantwortet_am, now()) ELSE beantwortet_am END
      WHERE id = $2 AND (NOT $4 OR zugewiesen_an IS NULL OR zugewiesen_an = $1::uuid)
      RETURNING id`, [adminId, input.id, input.status, input.claim]);
    if (!saved.rows[0]) throw new Error('Lead missing or already assigned');
    if (input.note) await leadKommentarHinzufuegen(input.id, `Следующий шаг: ${input.note}`, adminId, 'interne_notiz', client);
  });
}

/** Remove only the inbox copy; source inquiries and commercial records survive. */
export async function deleteTelegramConversation(adminId: string, id: string): Promise<void> {
  await mutateTelegramConversations(adminId, [id], 'delete');
}

export type InboxOperation = 'archive' | 'restore' | 'delete';

export async function mutateTelegramConversations(adminId: string, ids: string[], operation: InboxOperation): Promise<number> {
  if (!ids.length || ids.length > 20 || new Set(ids).size !== ids.length || !['archive', 'restore', 'delete'].includes(operation)) {
    throw new Error('Invalid conversation selection');
  }
  return withTransaction(async client => {
    const admin = await client.query(`SELECT id FROM sebo.benutzer
      WHERE id = $1 AND aktiv = true AND rolle IN ('admin', 'superadmin') FOR SHARE`, [adminId]);
    if (!admin.rowCount) throw new Error('Admin access revoked');
    // Cascades remove lead_messages and private lead_photos. Draft orders retain
    // their snapshots and lose only the optional lead_id reference (SET NULL).
    await client.query('SELECT id FROM sebo.leads WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE', [ids]);
    const statements = {
      delete: 'DELETE FROM sebo.leads WHERE id = ANY($1::uuid[]) RETURNING id',
      archive: "UPDATE sebo.leads SET status = 'archiviert' WHERE id = ANY($1::uuid[]) AND status <> 'archiviert' RETURNING id",
      restore: "UPDATE sebo.leads SET status = 'gelesen' WHERE id = ANY($1::uuid[]) AND status = 'archiviert' RETURNING id",
    };
    const changed = await client.query<{ id: string }>(statements[operation], [ids]);
    if (!changed.rowCount) return 0;
    const actions = { delete: 'lead.deleted', archive: 'lead.archived', restore: 'lead.restored' };
    await client.query(`INSERT INTO sebo.audit_log
      (actor_type, actor_id, action, resource_type, resource_id, metadata)
      SELECT 'admin', $1, $2, 'lead', id::text, '{"scope":"inbox_conversation"}'::jsonb
      FROM unnest($3::uuid[]) AS changed(id)`, [adminId, actions[operation], changed.rows.map(row => row.id)]);
    return changed.rowCount;
  });
}
