import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { createVipDraft, saveVipDraft, setVipMembership, setVipInterest, publishVipPreview, addVipPreviewImage, getAdminVipPreview } from '@/lib/db/vip';
import { releaseVipProductImages } from '@/lib/vip/product-images';
const media = vi.hoisted(() => ({ upload: vi.fn(async () => ({ url: '/uploads/released.webp', format: 'webp', dateigroesse: 3, breite: 1, hoehe: 1, sha256: 'a'.repeat(64) })) }));
vi.mock('@/lib/storage/vip-private', () => ({ readVipImage: async () => new Uint8Array([1,2,3]) }));
vi.mock('@/lib/storage/upload', () => ({ bildVerarbeiten: media.upload }));
import { vipToProductDraft, updateVipTask, vipWorklist } from '@/lib/db/vip-operations';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';

describe.skipIf(!testDbAvailable())('VIP operational workflow', () => {
  let admin: string;
  const db = () => getTestPool()!;
  beforeAll(async () => {
    await setupTestSchema(); __setPoolForTesting(db());
    admin = (await db().query("INSERT INTO sebo.benutzer(email, passwort_hash, rolle) VALUES ($1,'test','admin') RETURNING id", [randomUUID() + '@test.invalid'])).rows[0].id;
  }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function fixture() {
    const tgId = Math.floor(Math.random() * 1e12);
    const customer = (await db().query('INSERT INTO sebo.customers(email,telegram_chat_id) VALUES ($1,$2) RETURNING id', [randomUUID() + '@test.invalid', tgId])).rows[0].id;
    const preview = await createVipDraft(admin, `https://example.test/${randomUUID()}`);
    await saveVipDraft(admin, preview, { title: 'Ваза', description: 'Описание', vipPriceAmount: 99, vipPriceCurrency: 'EUR', imageRightsConfirmed: true });
    await addVipPreviewImage(preview, async () => ({ key: `vip/${preview}/${randomUUID()}.webp`, contentType: 'image/webp', size: 3 }));
    await publishVipPreview(admin, preview);
    await setVipMembership(admin, customer, true);
    return { preview, customer, tgId };
  }
  it('creates one assigned task for concurrent interest clicks', async () => {
    const { preview, customer, tgId } = await fixture();
    await Promise.all([setVipInterest(customer, preview, true, tgId), setVipInterest(customer, preview, true, tgId)]);
    const tasks = await vipWorklist(preview);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ status: 'offen', zugewiesen_an: admin, customer_id: customer });
  });
  it('preserves task progress on repeat clicks, cancels on withdrawal and reopens on renewed interest', async () => {
    const { preview, customer, tgId } = await fixture();
    await setVipInterest(customer, preview, true, tgId);
    const task = (await vipWorklist(preview))[0];
    await updateVipTask(admin, task.id, 'in_arbeit', 'Позвонить завтра', true);
    await setVipInterest(customer, preview, true, tgId);
    expect((await vipWorklist(preview))[0].status).toBe('in_arbeit');
    await setVipInterest(customer, preview, false, tgId);
    expect(await vipWorklist(preview)).toHaveLength(0);
    await expect(updateVipTask(admin, task.id, 'offen', '', true)).rejects.toThrow();
    expect((await db().query('SELECT status FROM sebo.tasks WHERE id=$1', [task.id])).rows[0].status).toBe('abgebrochen');
    await setVipInterest(customer, preview, true, tgId);
    expect((await vipWorklist(preview))[0]).toMatchObject({ id: task.id, status: 'offen', beschreibung: 'Позвонить завтра' });
  });
  it('transitions concurrent clicks to a single hidden zero-stock draft without private source fields', async () => {
    const { preview } = await fixture();
    const ids = await Promise.all([vipToProductDraft(preview), vipToProductDraft(preview)]);
    expect(ids[0]).toBe(ids[1]);
    const product = (await db().query('SELECT * FROM sebo.produkte WHERE id=$1', [ids[0]])).rows[0];
    expect(product).toMatchObject({ name: 'Ваза', beschreibung: 'Описание', preis: '99.00', waehrung: 'EUR', lagerbestand: 0, aktiv: false, b2c_mode: 'hidden' });
    expect(JSON.stringify(product)).not.toContain('example.test');
    expect((await db().query('SELECT status, produkt_id FROM sebo.vip_previews WHERE id=$1', [preview])).rows[0]).toMatchObject({ status: 'withdrawn', produkt_id: ids[0] });
    await saveVipDraft(admin, preview, { title: 'Ваза', description: 'Описание', vipPriceAmount: 99, vipPriceCurrency: 'EUR', imageRightsConfirmed: true });
    expect(await publishVipPreview(admin, preview)).toBe(false);
  });
  it('links a uniquely coded existing product without overwriting stock or creating another product', async () => {
    const first = await fixture();
    const second = await fixture();
    const productId = await vipToProductDraft(first.preview);
    // Clear first relationship to simulate a product originally entered independently.
    await db().query('UPDATE sebo.vip_previews SET produkt_id=NULL WHERE id=$1', [first.preview]);
    const code = `TEST-${randomUUID().slice(0, 15)}`;
    await db().query('UPDATE sebo.produkte SET artikel_code=$2, lagerbestand=3 WHERE id=$1', [productId, code]);
    expect(await vipToProductDraft(second.preview, code)).toBe(productId);
    expect((await db().query('SELECT lagerbestand FROM sebo.produkte WHERE id=$1', [productId])).rows[0].lagerbestand).toBe(3);
    await expect(vipToProductDraft(first.preview, code)).rejects.toThrow();
  });
  it('releases reviewed photos once and refuses an outdated image selection', async () => {
    const { preview } = await fixture();
    const product = await vipToProductDraft(preview);
    const imageIds = (await getAdminVipPreview(preview))!.imageIds;
    media.upload.mockClear();
    await expect(releaseVipProductImages(preview, [randomUUID()])).rejects.toThrow('Images changed');
    expect(media.upload).not.toHaveBeenCalled();
    await Promise.all([releaseVipProductImages(preview, imageIds), releaseVipProductImages(preview, imageIds)]);
    expect(media.upload).toHaveBeenCalledTimes(1);
    expect((await db().query('SELECT * FROM sebo.produktbilder WHERE produkt_id=$1', [product])).rows).toHaveLength(1);
  });
});
