import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
const m = vi.hoisted(() => ({ album: vi.fn(), photo: vi.fn(), edit: vi.fn(), remove: vi.fn() }));
vi.mock('@/lib/telegram/neuheiten', () => ({ loadBroadcastBotToken: async () => 'test', broadcastProduktInKanal: vi.fn() }));
vi.mock('@/lib/telegram/client', () => ({ sendMediaGroup: m.album, sendPhoto: m.photo, editMessageMedia: m.edit, editMessageText: m.edit, editMessageCaption: m.edit, deleteMessage: m.remove }));
import { appendChannelGallery } from '@/lib/telegram/product-channel-gallery';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';

describe.skipIf(!testDbAvailable())('product channel albums (isolated PostgreSQL)', () => {
  const db = () => getTestPool()!;
  let next: number;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  beforeEach(() => {
    vi.resetAllMocks(); next = 100;
    m.album.mockImplementation(async (_token, _chat, photos: string[]) => photos.map(() => ({ message_id: next++ })));
    m.photo.mockImplementation(async () => ({ message_id: next++ }));
    m.edit.mockResolvedValue(true); m.remove.mockResolvedValue(true);
  });
  async function piece(kind: string | null = 'album', count = 3) {
    const id = (await db().query(`INSERT INTO sebo.produkte(name,slug,preis,aktiv,verkauft,lagerbestand,b2c_mode)
      VALUES ('Ваза',$1,120,true,false,1,'visible') RETURNING id`, [randomUUID()])).rows[0].id;
    for (let i = 0; i < count; i++) await db().query('INSERT INTO sebo.produktbilder(produkt_id,url,sortierung,ist_hauptbild) VALUES($1,$2,$3,$4)', [id, `https://example.test/${i}.jpg`, i, i === 1]);
    const post = (await db().query(`INSERT INTO sebo.telegram_product_posts(produkt_id,chat_id,message_id,state,content_kind,original_content)
      VALUES ($1,'@galerie',10,'sent',$2,'Original') RETURNING id`, [id, kind])).rows[0].id;
    return { id, post };
  }
  it('applies the migration idempotently and stores albums without changing legacy defaults', async () => {
    await db().query(readFileSync('sql/128_product_channel_albums.sql', 'utf8'));
    const { post } = await piece();
    const stored = (await db().query('SELECT content_kind,media_messages,media_sync_state FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0];
    expect(stored).toEqual({ content_kind: 'album', media_messages: [], media_sync_state: 'idle' });
  });
  it('persists every photo ID in canonical main-first order and never resends on another save', async () => {
    const { id, post } = await piece();
    expect(await appendChannelGallery(id)).toEqual({ ok: true });
    expect(m.album.mock.calls[0][2]).toEqual(['https://example.test/1.jpg', 'https://example.test/0.jpg', 'https://example.test/2.jpg']);
    const stored = (await db().query('SELECT media_messages,media_sync_state FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0];
    expect(stored.media_messages).toHaveLength(3); expect(stored.media_sync_state).toBe('idle');
    expect((await synchronizeProductChannel(id, false)).ok).toBe(true);
    expect(m.album).toHaveBeenCalledOnce(); expect(m.photo).not.toHaveBeenCalled();
  });
  it('extends legacy photo messages using only remaining pictures', async () => {
    const { id } = await piece('photo');
    await appendChannelGallery(id);
    expect(m.album.mock.calls[0][2]).toEqual(['https://example.test/0.jpg', 'https://example.test/2.jpg']);
  });
  it('blocks unknown legacy types before any photo request', async () => {
    const { id } = await piece(null);
    expect((await appendChannelGallery(id)).ok).toBe(false);
    expect(m.album).not.toHaveBeenCalled(); expect(m.photo).not.toHaveBeenCalled();
  });
  it('commits the claim before sending and serializes a concurrent hide with the batch', async () => {
    const { id, post } = await piece('album', 12);
    let release!: () => void;
    const paused = new Promise<void>(resolve => { release = resolve; });
    m.album.mockImplementationOnce(async (_t, _c, urls: string[]) => {
      expect((await db().query('SELECT media_sync_state FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].media_sync_state).toBe('sending');
      await paused;
      return urls.map(() => ({ message_id: next++ }));
    });
    const sending = appendChannelGallery(id);
    await vi.waitFor(() => expect(m.album).toHaveBeenCalledOnce());
    const hiding = db().query('UPDATE sebo.produkte SET aktiv=false WHERE id=$1 /*album_hide_probe*/', [id]);
    try {
      await vi.waitFor(async () => {
        const waiting = (await db().query("SELECT 1 FROM pg_stat_activity WHERE query LIKE '%/*album_hide_probe*/%' AND wait_event_type='Lock'")).rowCount;
        expect(waiting).toBeGreaterThan(0);
      });
    } finally { release(); }
    await hiding; expect((await sending).ok).toBe(true);
    expect(m.album).toHaveBeenCalledOnce(); expect(m.photo).not.toHaveBeenCalled();
    expect((await db().query('SELECT media_messages FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].media_messages).toHaveLength(10);
  });
  it('keeps an ambiguous batch blocked after transaction rollback', async () => {
    const { id, post } = await piece();
    m.album.mockRejectedValue(new Error('timeout'));
    expect((await appendChannelGallery(id)).ok).toBe(false);
    expect((await db().query('SELECT media_sync_state FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].media_sync_state).toBe('uncertain');
    expect((await appendChannelGallery(id)).ok).toBe(false); expect(m.album).toHaveBeenCalledOnce();
  });
  it('keeps removal failures visible and the ledger intact for safe retry', async () => {
    const { id, post } = await piece(); await appendChannelGallery(id);
    await db().query('DELETE FROM sebo.produktbilder WHERE produkt_id=$1 AND sortierung=2', [id]);
    m.remove.mockRejectedValueOnce(new Error("message can't be deleted"));
    expect((await synchronizeProductChannel(id, false)).ok).toBe(false);
    expect((await db().query('SELECT kanal_sync_fehler FROM sebo.produkte WHERE id=$1', [id])).rows[0].kanal_sync_fehler).toBeTruthy();
    expect((await db().query('SELECT media_messages FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].media_messages).toHaveLength(3);
    expect((await synchronizeProductChannel(id, false)).ok).toBe(true);
    expect((await db().query('SELECT media_messages FROM sebo.telegram_product_posts WHERE id=$1', [post])).rows[0].media_messages).toHaveLength(2);
    expect(m.album).toHaveBeenCalledOnce();
  });
});
