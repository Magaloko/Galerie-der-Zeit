import { query, withTransaction } from '@/lib/db';
import { publicationMissing } from '@/app/(telegram)/tg/admin/produkte/[id]/editor-model';

export type ChannelRecoveryPost = {
  id: string; chat_id: string; message_id: number | null;
  state: string; media_sync_state: string; photo_count: number;
};
export class ProductChannelRecoveryBlocked extends Error {}

export async function loadProductChannelRecovery(id: string): Promise<ChannelRecoveryPost[]> {
  return (await query<ChannelRecoveryPost>(`SELECT id,chat_id,message_id,state,media_sync_state,
    jsonb_array_length(media_messages) + CASE WHEN content_kind='photo' AND message_id IS NOT NULL THEN 1 ELSE 0 END AS photo_count
    FROM sebo.telegram_product_posts WHERE produkt_id=$1 ORDER BY id`, [id])).rows;
}

/** The exact old receipt IDs are a one-use confirmation. Never clear by product
 * alone: a repeated request must not erase a new sent/uncertain publication. */
export async function clearConfirmedProductChannelPosts(input: {
  id: string; name: string; postIds: string[]; intent: 'delete' | 'publish'; actorId: string;
}): Promise<void> {
  await withTransaction(async client => {
    const product = (await client.query<{
      name: string; aktiv: boolean; b2c_mode: string; verkauft: boolean; lagerbestand: number;
      preis: number; kategorie_id: number | null; image_count: number; pending_photos: number; archived_at?: string | null;
    }>(`SELECT p.name,p.aktiv,p.b2c_mode,p.verkauft,p.lagerbestand,p.preis,p.kategorie_id,NULLIF(p.meta->>'admin_archived_at','') AS archived_at,
      (SELECT count(*)::int FROM sebo.produktbilder b WHERE b.produkt_id=p.id) AS image_count,
      (SELECT count(*)::int FROM sebo.tg_photo_receipts r JOIN sebo.tg_photo_groups g ON g.id=r.group_id
        WHERE g.produkt_id=p.id AND r.status='pending') AS pending_photos
      FROM sebo.produkte p WHERE p.id=$1 FOR UPDATE OF p`, [input.id])).rows[0];
    if (!product) throw new ProductChannelRecoveryBlocked('Товар не найден. Обновите страницу.');
    if (product.name !== input.name) throw new ProductChannelRecoveryBlocked('Название изменилось. Обновите страницу и проверьте товар ещё раз.');
    const posts = (await client.query<ChannelRecoveryPost & Record<string, unknown>>(
      'SELECT * FROM sebo.telegram_product_posts WHERE produkt_id=$1 ORDER BY id FOR UPDATE', [input.id])).rows;
    const expected = [...input.postIds].sort();
    const actual = posts.map(post => post.id).sort();
    if (!actual.length || new Set(expected).size !== expected.length || actual.length !== expected.length || actual.some((id, i) => id !== expected[i])) {
      throw new ProductChannelRecoveryBlocked('Публикации изменились или подтверждение уже использовано. Обновите страницу и проверьте канал; новая публикация сохранена.');
    }
    if (posts.some(post => !['sent', 'uncertain'].includes(post.state) || !['idle', 'uncertain'].includes(post.media_sync_state))) {
      throw new ProductChannelRecoveryBlocked('Публикация или фото ещё отправляются. Дождитесь завершения и проверьте раздел «Канал».');
    }
    if (input.intent === 'publish') {
      if (product.archived_at || !product.aktiv || !['visible', 'teaser'].includes(product.b2c_mode) || product.verkauft || product.lagerbestand <= 0) {
        throw new ProductChannelRecoveryBlocked('Повторная публикация доступна только для опубликованного товара в наличии. Проверьте редактор.');
      }
      if (publicationMissing(product, product.image_count).length || product.pending_photos > 0) {
        throw new ProductChannelRecoveryBlocked('Перед публикацией проверьте название, цену, категорию и фотографии; дождитесь завершения загрузки фото.');
      }
    }
    // Archival is deliberately transactional and mandatory, unlike best-effort
    // auditLog: losing message/photo receipts must roll the reset back.
    await client.query(`INSERT INTO sebo.audit_log(actor_type,actor_id,action,resource_type,resource_id,metadata,severity)
      VALUES ('admin',$1,'product.channel_old_posts_confirmed_deleted','product',$2,$3::jsonb,'warn')`,
    [input.actorId, input.id, JSON.stringify({ name: input.name, intent: input.intent, confirmedDeleted: true, posts })]);
    await client.query('DELETE FROM sebo.telegram_product_posts WHERE produkt_id=$1 AND id=ANY($2::uuid[])', [input.id, input.postIds]);
    await client.query('UPDATE sebo.produkte SET kanal_gepostet_am=NULL,kanal_sync_am=NULL,kanal_sync_fehler=NULL WHERE id=$1', [input.id]);
  });
}
