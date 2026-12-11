import { withTransaction } from './index';

export async function setOrderAdminArchived(actorId: string, id: string, archived: boolean): Promise<void> {
  await withTransaction(async client => {
    const actor = await client.query("SELECT id FROM sebo.benutzer WHERE id=$1 AND aktiv=true AND rolle IN ('admin','superadmin') FOR SHARE",[actorId]);
    if (!actor.rows[0]) throw new Error('archive-forbidden');
    const order = await client.query<{admin_archived_at:string|null}>('SELECT admin_archived_at FROM sebo.orders WHERE id=$1 FOR UPDATE',[id]);
    if (!order.rows[0]) throw new Error('archive-missing');
    if (Boolean(order.rows[0].admin_archived_at) === archived) return;
    await client.query('UPDATE sebo.orders SET admin_archived_at=CASE WHEN $2 THEN now() ELSE NULL END,admin_archived_by=CASE WHEN $2 THEN $3::uuid ELSE NULL END WHERE id=$1',[id,archived,actorId]);
    await client.query("INSERT INTO sebo.audit_log(actor_type,actor_id,action,resource_type,resource_id,metadata,severity) VALUES ('admin',$1,$2,'order',$3,$4::jsonb,'info')",[actorId,archived?'order.admin.archive':'order.admin.restore',id,JSON.stringify({archived})]);
  });
}
