import { withTransaction } from '@/lib/db';

export class ProductArchiveBlocked extends Error {}

/** Keep order, inventory, media and channel relationships; only leave the working catalogue. */
export async function setTelegramProductArchived(id: string, confirmedName: string, archived: boolean, actorId: string): Promise<void> {
  await withTransaction(async client => {
    const product = (await client.query<{ name: string }>('SELECT name FROM sebo.produkte WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if (!product) throw new ProductArchiveBlocked('Товар не найден. Обновите список.');
    if (product.name !== confirmedName) throw new ProductArchiveBlocked('Название изменилось. Обновите список и проверьте товар ещё раз.');
    await client.query(archived
      ? `UPDATE sebo.produkte SET aktiv=false, b2c_mode='hidden',
          meta=COALESCE(meta,'{}'::jsonb)||jsonb_build_object('admin_archived_at',now(),'admin_archived_by',$2::text)
          WHERE id=$1`
      : `UPDATE sebo.produkte SET aktiv=false, b2c_mode='hidden',
          meta=COALESCE(meta,'{}'::jsonb)-'admin_archived_at'-'admin_archived_by' WHERE id=$1`,
    archived ? [id,actorId] : [id]);
  });
}
