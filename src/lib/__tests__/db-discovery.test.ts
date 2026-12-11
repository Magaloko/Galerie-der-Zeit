import { productStartDestination } from '@/lib/telegram/product-entry';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
import { discoveryGallery } from '@/lib/db/discovery';
import { katalogProdukte } from '@/lib/db/produkte-public';
import { wunschlisteHinzufuegen } from '@/lib/db/wunschliste';

describe.skipIf(!testDbAvailable())('public discovery (PostgreSQL)', () => {
  const db = () => getTestPool()!;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function category() {
    return (await db().query("INSERT INTO sebo.kategorien(name,slug,aktiv) VALUES ('Часы',$1,true) RETURNING id,slug", [randomUUID()])).rows[0];
  }
  async function piece() {
    const cat = await category();
    return { cat, ...(await db().query(`INSERT INTO sebo.produkte(name,slug,kategorie_id,preis,originalpreis,einkaufspreis,lagerbestand,aktiv,verkauft,b2c_mode,veroeffentlicht_am,meta,hauptbild_url)
      VALUES ('Часы',$1,$2,750000,800000,150,7,true,false,'visible',now(),'{"sourcing":{"private":"secret"},"versandstandort":"almaty"}','/uploads/legacy.jpg') RETURNING id,slug`, [randomUUID(), cat.id])).rows[0] };
  }
  it('returns all photos main-first with URL deduplication and a safe product DTO', async () => {
    const p = await piece();
    for (const [url, main, sort] of [['/uploads/a.jpg', false, 0], ['/uploads/b.jpg', true, 1], ['/uploads/a.jpg', false, 2]]) {
      await db().query('INSERT INTO sebo.produktbilder(produkt_id,url,ist_hauptbild,sortierung) VALUES($1,$2,$3,$4)', [p.id, url, main, sort]);
    }
    const result = await discoveryGallery(p.slug);
    expect(result?.images).toEqual(['/uploads/b.jpg', '/uploads/a.jpg']);
    expect(result?.product).toMatchObject({ price: 750000, location: 'almaty' });
    expect(JSON.stringify(result)).not.toMatch(/secret|sourcing|einkaufspreis|lagerbestand/);
  });
  it('uses a legacy main photo only when no gallery photos exist', async () => {
    const p = await piece(); expect((await discoveryGallery(p.slug))?.images).toEqual(['/uploads/legacy.jpg']);
  });
  it.each(["aktiv=false", "verkauft=true", "lagerbestand=0", "b2c_mode='hidden'", "veroeffentlicht_am=NULL", "reserviert_bis=now()+interval '1 day'"] )('does not expose photos for unavailable state %s', async change => {
    const p = await piece(); await db().query(`UPDATE sebo.produkte SET ${change} WHERE id=$1`, [p.id]);
    expect(await discoveryGallery(p.slug)).toBeNull();
  });
  it('does not expose a product from an inactive category', async () => {
    const p = await piece(); await db().query('UPDATE sebo.kategorien SET aktiv=false WHERE id=$1', [p.cat.id]);
    expect(await discoveryGallery(p.slug)).toBeNull();
  });
  it('never exposes teaser prices or exact stock', async () => {
    const p = await piece(); await db().query("UPDATE sebo.produkte SET b2c_mode='teaser' WHERE id=$1", [p.id]);
    const result = await discoveryGallery(p.slug);
    expect(result?.product.price).toBeNull(); expect(JSON.stringify(result)).not.toMatch(/750000|800000|lagerbestand/);
  });
  it('paginates equal-sort products deterministically without missing or duplicated IDs', async () => {
    const cat = await category();
    await db().query(`INSERT INTO sebo.produkte(name,slug,kategorie_id,preis,lagerbestand,aktiv,verkauft,b2c_mode,veroeffentlicht_am)
      SELECT 'Часы',$1||'-'||i,$2,100,1,true,false,'visible','2026-01-01' FROM generate_series(1,25) i`, [randomUUID(), cat.id]);
    const first = await katalogProdukte({ kategorie: cat.slug, seite: 1, limit: 20, nur_verfuegbar: true });
    const second = await katalogProdukte({ kategorie: cat.slug, seite: 2, limit: 20, nur_verfuegbar: true });
    expect(first.items).toHaveLength(20); expect(second.items).toHaveLength(5);
    expect(new Set([...first.items, ...second.items].map(p => p.id)).size).toBe(25);
  });
  it('acknowledges only the request that newly inserted a wishlist entry', async () => {
    const p = await piece(), token = randomUUID();
    expect(await wunschlisteHinzufuegen(token, p.id)).toBe(true);
    expect(await wunschlisteHinzufuegen(token, p.id)).toBe(false);
    expect((await db().query('SELECT 1 FROM sebo.wunschliste WHERE session_token=$1 AND produkt_id=$2', [token, p.id])).rowCount).toBe(1);
  });
  it('resolves real public UUIDs to exact product and contact routes',async()=>{
    const p=await piece();
    expect(await productStartDestination('item_'+p.id)).toBe('/tg/produkt/'+p.slug);
    const dest=await productStartDestination('ask_'+p.id);
    expect(new URL('https://example.test'+dest).searchParams.get('produkt')).toBe(p.id);
  });
  it('rejects hidden products and inactive categories at the channel entry boundary',async()=>{
    const p=await piece();
    await db().query("UPDATE sebo.produkte SET b2c_mode='hidden' WHERE id=$1",[p.id]);
    expect(await productStartDestination('item_'+p.id)).toBeNull();
    await db().query("UPDATE sebo.produkte SET b2c_mode='visible' WHERE id=$1",[p.id]);
    await db().query('UPDATE sebo.kategorien SET aktiv=false WHERE id=$1',[p.cat.id]);
    expect(await productStartDestination('ask_'+p.id)).toBeNull();
  });
});
