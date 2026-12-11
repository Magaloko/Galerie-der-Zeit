import { withTransaction } from '@/lib/db';

export type ProductRemovalResolution = {
  kind: 'orders' | 'channel' | 'reservation' | 'vip' | 'import' | 'draft-orders' | 'photos' | 'sold';
  orders?: { id: string; order_number: number; status: string; unpaid: boolean }[];
};

export class ProductDeleteBlocked extends Error {
  constructor(message: string, readonly resolution?: ProductRemovalResolution) { super(message); }
}

export async function deleteTelegramProduct(id: string, confirmedName: string): Promise<void> {
  await withTransaction(async client => {
    // Serializes publication, intake, reservations and FK-backed order creation.
    const result = await client.query<{ name: string; verkauft: boolean; reserved: boolean }>(
      `SELECT name, verkauft, COALESCE(reserviert_bis > now(), false) AS reserved
       FROM sebo.produkte WHERE id=$1 FOR UPDATE`, [id]);
    const product = result.rows[0];
    if (!product) return; // A retry after a successful deletion is harmless.
    if (product.name !== confirmedName) throw new ProductDeleteBlocked('Название изменилось. Обновите страницу и проверьте товар ещё раз.');
    if (product.verkauft) throw new ProductDeleteBlocked('Товар уже продан. Используйте «Скрыть», чтобы сохранить историю продаж.', { kind: 'sold' });
    if (product.reserved) throw new ProductDeleteBlocked('Товар в резерве. Сначала завершите или отмените резерв.', { kind: 'reservation' });
    // Lock the order status/payment evidence too. Failed/cancelled provider
    // checkouts can still receive a late payment; any evidence keeps the link.
    // Independent order-item snapshots
    // survive product deletion through their existing ON DELETE SET NULL FK.
    const orders = (await client.query<{ id: string; order_number: number; status: string; unpaid: boolean; snapshot_complete: boolean }>(
      `SELECT o.id,o.order_number,o.status,
        (o.payment_status IN ('unpaid','failed') AND o.bezahlt_am IS NULL AND o.anzahlung_bezahlt_am IS NULL
         AND NULLIF(o.stripe_session_id,'') IS NULL AND NULLIF(o.stripe_payment_intent,'') IS NULL
         AND o.payment_method IS NULL AND o.payment_reference IS NULL
         AND COALESCE(o.payment_meta,'{}'::jsonb) = '{}'::jsonb
         AND NOT EXISTS(SELECT 1 FROM sebo.payment_provider_records r WHERE r.order_id=o.id)) AS unpaid,
        NOT EXISTS(SELECT 1 FROM sebo.order_items i WHERE i.order_id=o.id AND i.produkt_id=$1
          AND (NULLIF(trim(i.produkt_name),'') IS NULL OR i.menge <= 0 OR i.einzelpreis_cents < 0 OR i.zeile_total_cents < 0)) AS snapshot_complete
       FROM sebo.orders o WHERE EXISTS(SELECT 1 FROM sebo.order_items i WHERE i.order_id=o.id AND i.produkt_id=$1)
       ORDER BY o.id FOR UPDATE OF o`, [id])).rows;
    const blockingOrders = orders.filter(order => order.status !== 'cancelled' || !order.unpaid || !order.snapshot_complete);
    if (blockingOrders.length) throw new ProductDeleteBlocked(
      'Товар связан с заказом, который ещё не отменён, имеет платёжные данные или требует сохранения карточки. Откройте заказ ниже. Можно скрыть товар с витрины или убрать в архив, сохранив историю заказов.',
      { kind: 'orders', orders: blockingOrders.map(({ id, order_number, status, unpaid }) => ({ id, order_number, status, unpaid })) });
    const checks: [string, string, ProductRemovalResolution['kind']][] = [
      ["SELECT 1 FROM sebo.inventory_reservations WHERE produkt_id=$1 AND status='active' LIMIT 1", 'У товара есть действующий складской резерв. Завершите или отмените резерв перед удалением.', 'reservation'],
      ['SELECT 1 FROM sebo.draft_order_items WHERE produkt_id=$1 LIMIT 1', 'Товар связан с черновиком заказа. Уберите его из черновика заказа или используйте «Скрыть».', 'draft-orders'],
      ['SELECT 1 FROM sebo.telegram_product_posts WHERE produkt_id=$1 LIMIT 1', 'Сначала удалите старую публикацию и все её фото в Telegram-канале. Затем подтвердите удаление ниже — карточку можно будет удалить или опубликовать заново.', 'channel'],
      ['SELECT 1 FROM sebo.vip_previews WHERE produkt_id=$1 LIMIT 1', 'Товар связан с VIP-предложением. Уберите связь в разделе VIP или используйте «Скрыть».', 'vip'],
      [`SELECT 1 FROM sebo.tg_photo_receipts r JOIN sebo.tg_photo_groups g ON g.id=r.group_id
        WHERE g.produkt_id=$1 AND r.status='pending' LIMIT 1`, 'Фото ещё обрабатываются. Дождитесь завершения загрузки.', 'photos'],
    ];
    for (const [sql, message, kind] of checks) {
      if ((await client.query(sql, [id])).rows.length) throw new ProductDeleteBlocked(message, { kind });
    }
    // Keep intake tombstones and storage files; never remove shared media objects.
    try {
      await client.query('DELETE FROM sebo.produkte WHERE id=$1', [id]);
    } catch (error) {
      // Migration119 provenance must survive; do not query its tables before activation.
      if (error && typeof error === 'object' && 'code' in error && error.code === '23503'
          && 'constraint' in error && error.constraint === 'telegram_channel_drafts_produkt_id_fkey') {
        throw new ProductDeleteBlocked('Товар связан с импортом из Telegram-канала. Используйте «Скрыть», чтобы сохранить источник и историю проверки.', { kind: 'import' });
      }
      throw error;
    }
  });
}
