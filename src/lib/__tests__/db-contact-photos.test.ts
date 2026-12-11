import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { storeContactLead } from '@/lib/db/lead-photos';
import { leadMessages } from '@/lib/db/leads';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
describe.skipIf(!testDbAvailable())('private inquiry photos in PostgreSQL', () => {
  const db = () => getTestPool()!;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 180000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  const input = () => ({ quelle: 'telegram' as const, externe_id: 'photo-test:'+randomUUID(), text: 'Ищу такую вазу' });
  it('saves the inquiry, message metadata and image bytes atomically and retries without duplication', async () => {
    const request = input();
    const saved = await storeContactLead(request, [Buffer.from('normalized-photo')]);
    const messages = await leadMessages(saved.id);
    expect(messages).toHaveLength(1); expect(messages[0].attachments).toHaveLength(1);
    const photo = (await db().query('SELECT id,image_data FROM sebo.lead_photos WHERE lead_id=$1', [saved.id])).rows;
    expect(photo).toHaveLength(1); expect(photo[0].image_data.toString()).toBe('normalized-photo');
    expect(messages[0].attachments[0].url).toBe('/api/lead-photos/'+photo[0].id);
    expect(await storeContactLead(request, [Buffer.from('retry-photo')])).toEqual({ id: saved.id, created: false });
    expect(await leadMessages(saved.id)).toHaveLength(1);
    expect((await db().query('SELECT image_data FROM sebo.lead_photos WHERE lead_id=$1', [saved.id])).rows).toHaveLength(1);
  });
  it('rolls back the lead and initial message when storing an image fails', async () => {
    await db().query("CREATE FUNCTION sebo.reject_test_photo() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'photo fixture failure'; END $$; CREATE TRIGGER reject_test_photo BEFORE INSERT ON sebo.lead_photos FOR EACH ROW EXECUTE FUNCTION sebo.reject_test_photo()");
    const request = input();
    try {
      await expect(storeContactLead(request, [Buffer.from('photo')])).rejects.toThrow('photo fixture failure');
      expect((await db().query('SELECT id FROM sebo.leads WHERE externe_id=$1', [request.externe_id])).rows).toHaveLength(0);
      expect((await db().query('SELECT id FROM sebo.lead_messages WHERE externe_id=$1', [request.externe_id])).rows).toHaveLength(0);
    } finally { await db().query('DROP TRIGGER reject_test_photo ON sebo.lead_photos; DROP FUNCTION sebo.reject_test_photo()'); }
  });
  it('reapplies migration safely, keeps row security enabled and cascades photos with deleted test leads', async () => {
    await db().query(readFileSync('sql/129_contact_request_photos.sql','utf8'));
    expect((await db().query("SELECT relrowsecurity FROM pg_class WHERE oid='sebo.lead_photos'::regclass")).rows[0].relrowsecurity).toBe(true);
    const saved = await storeContactLead(input(), [Buffer.from('photo')]);
    await db().query('DELETE FROM sebo.leads WHERE id=$1', [saved.id]);
    expect((await db().query('SELECT id FROM sebo.lead_photos WHERE lead_id=$1', [saved.id])).rows).toHaveLength(0);
  });
  it('preserves a text-only message without requiring any photo row', async () => {
    const saved = await storeContactLead(input(), []);
    expect(await leadMessages(saved.id)).toHaveLength(1);
    expect((await leadMessages(saved.id))[0].attachments).toEqual([]);
    expect((await db().query('SELECT id FROM sebo.lead_photos WHERE lead_id=$1', [saved.id])).rows).toHaveLength(0);
  });
  it('coalesces concurrent retries into one message and one photo',async()=>{
    const request=input();
    const results=await Promise.all([storeContactLead(request,[Buffer.from('photo-a')]),storeContactLead(request,[Buffer.from('photo-b')])]);
    expect(new Set(results.map(result=>result.id)).size).toBe(1);expect(results.filter(result=>result.created)).toHaveLength(1);
    expect(await leadMessages(results[0].id)).toHaveLength(1);
    expect((await db().query('SELECT id FROM sebo.lead_photos WHERE lead_id=$1',[results[0].id])).rows).toHaveLength(1);
  });
});
