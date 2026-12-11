import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { __setPoolForTesting } from "@/lib/db";
import * as vip from "@/lib/db/vip";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";

describe.skipIf(!testDbAvailable())("VIP editorial transactions", () => {
  let admin: string;
  const input = { title: "Ваза", description: "Фарфор, хорошее состояние", vipPriceAmount: null, vipPriceCurrency: null, imageRightsConfirmed: true };
  beforeAll(async () => {
    await setupTestSchema(); __setPoolForTesting(getTestPool());
    admin = (await getTestPool()!.query("INSERT INTO sebo.benutzer (email, passwort_hash) VALUES ('vip-editor@test.invalid', 'test') RETURNING id")).rows[0].id;
  }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  const draft = () => vip.createVipDraft(admin, `https://example.test/${randomUUID()}`);
  const state = async (id: string) => (await getTestPool()!.query("SELECT * FROM sebo.vip_previews WHERE id=$1", [id])).rows[0];
  const image = (id: string) => vip.addVipPreviewImage(id, async () => ({ key: randomUUID(), contentType: "image/webp", size: 3 }));
  async function ready() { const id = await draft(); await vip.saveVipDraft(admin, id, input); await image(id); return id; }

  it("creates a link-only draft and reuses the canonical link without overwriting edits", async () => {
    const url = `https://EXAMPLE.test/${randomUUID()}`;
    const id = await vip.createVipDraft(admin, url + "#one");
    expect((await state(id)).status).toBe("draft");
    await vip.saveVipDraft(admin, id, input);
    expect(await vip.createVipDraft(admin, url + "#two")).toBe(id);
    expect((await state(id)).title).toBe("Ваза");
  });
  it("deduplicates concurrent creates", async () => {
    const url = `https://example.test/${randomUUID()}`;
    const ids = await Promise.all([vip.createVipDraft(admin, url), vip.createVipDraft(admin, url)]);
    expect(ids[0]).toBe(ids[1]);
  });
  it.each(["title", "description", "image", "rights"])("rejects publication missing %s", async (missing) => {
    const id = await draft();
    await vip.saveVipDraft(admin, id, { ...input, title: missing === "title" ? " " : input.title, description: missing === "description" ? " " : input.description, imageRightsConfirmed: missing !== "rights" });
    if (missing !== "image") await image(id);
    expect(await vip.publishVipPreview(admin, id)).toBe(false);
    expect((await state(id)).status).toBe("draft");
  });
  it("records explicit publication then demotes changes atomically", async () => {
    const id = await ready();
    expect(await vip.publishVipPreview(admin, id)).toBe(true);
    expect(await vip.publishVipPreview(admin, id)).toBe(false);
    expect(await state(id)).toMatchObject({ status: "visible", freigegeben_von: admin });
    expect((await state(id)).freigegeben_am).toBeInstanceOf(Date);
    await vip.saveVipDraft(admin, id, { ...input, title: "Новый текст", vipPriceAmount: 123.45, vipPriceCurrency: "EUR" });
    expect(await state(id)).toMatchObject({ status: "draft", title: "Новый текст", vip_price_amount: "123.45", freigegeben_von: null, freigegeben_am: null });
  });
  it("rejects invalid money before changing a visible card", async () => {
    const id = await ready(); await vip.publishVipPreview(admin, id);
    await expect(vip.saveVipDraft(admin, id, { ...input, vipPriceAmount: -1, vipPriceCurrency: "EUR" })).rejects.toThrow();
    expect((await state(id)).status).toBe("visible");
  });
  it("withdraws immediately from feed and image access while retaining interest history", async () => {
    const id = await ready(); await vip.publishVipPreview(admin, id);
    const row = await vip.getAdminVipPreview(id);
    await vip.withdrawVipPreview(admin, id);
    expect((await state(id)).status).toBe("withdrawn");
    expect((await state(id)).zurueckgezogen_am).toBeInstanceOf(Date);
    expect((await vip.listVisibleVipPreviews(randomUUID())).some(p => p.id === id)).toBe(false);
    expect(await vip.getVipImageKey(row!.imageIds[0], false)).toBeNull();
  });
  it("reorders only the complete owned set, demotes and deletes only owned image rows", async () => {
    const id = await ready(); const a = (await vip.getAdminVipPreview(id))!.imageIds[0]; const b = await image(id);
    await vip.publishVipPreview(admin, id);
    await expect(vip.reorderVipImages(admin, id, [a, randomUUID()])).rejects.toThrow();
    expect((await state(id)).status).toBe("visible");
    await vip.reorderVipImages(admin, id, [b, a]);
    expect((await state(id)).status).toBe("draft");
    expect((await vip.getAdminVipPreview(id))!.imageIds).toEqual([b, a]);
    await vip.publishVipPreview(admin, id);
    await expect(vip.deleteVipPreviewImage(admin, id, randomUUID())).rejects.toThrow();
    expect((await state(id)).status).toBe("visible");
    await vip.deleteVipPreviewImage(admin, id, b);
    expect((await state(id)).status).toBe("draft");
    expect(await vip.getVipImageKey(b, true)).toBeNull();
  });
  it("serializes publication behind pending image edits", async () => {
    const id = await ready();
    let release!: () => void; let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const unblock = new Promise<void>(resolve => { release = resolve; });
    const upload = vip.addVipPreviewImage(id, async () => { entered(); await unblock; return { key: randomUUID(), contentType: "image/webp", size: 3 }; });
    await started;
    let published = false;
    const publication = vip.publishVipPreview(admin, id).then(result => { published = true; return result; });
    try {
      // Observe PostgreSQL waiting on the actual publication SELECT, not a
      // timer that could pass merely because publication has not started yet.
      await expect.poll(async () => (await getTestPool()!.query(
        `SELECT 1 FROM pg_stat_activity
         WHERE datname = current_database() AND pid <> pg_backend_pid()
           AND query = $1 AND wait_event_type = 'Lock'
           AND cardinality(pg_blocking_pids(pid)) > 0`,
        ["SELECT id FROM sebo.vip_previews WHERE id = $1 FOR UPDATE"],
      )).rowCount, { timeout: 3000 }).toBe(1);
      expect(published).toBe(false);
      expect((await state(id)).status).toBe("draft");
    } finally { release(); await upload; }
    expect(await publication).toBe(true);
    expect((await vip.getAdminVipPreview(id))!.imageIds).toHaveLength(2);
  });
  it("rejects publishing unseen concurrent image or text changes using the reviewed token", async () => {
    const id = await ready();
    const old = (await vip.getAdminVipPreview(id))!;
    await image(id);
    expect(await vip.publishVipPreview(admin, id, old.reviewToken)).toBe(false);
    expect((await state(id)).status).toBe("draft");
    const withImage = (await vip.getAdminVipPreview(id))!;
    await vip.saveVipDraft(admin, id, { ...input, title: "Изменено другим сотрудником" });
    expect(await vip.publishVipPreview(admin, id, withImage.reviewToken)).toBe(false);
    const current = (await vip.getAdminVipPreview(id))!;
    expect(await vip.publishVipPreview(admin, id, current.reviewToken)).toBe(true);
  });
  it("lists only active interests with customer identity and timestamp", async () => {
    const id = await draft();
    const customer = (await getTestPool()!.query("INSERT INTO sebo.customers (email, vorname, nachname) VALUES ($1, 'Анна', 'Иванова') RETURNING id", [randomUUID() + "@test.invalid"])).rows[0].id;
    await getTestPool()!.query("INSERT INTO sebo.vip_interests (preview_id, customer_id) VALUES ($1,$2)", [id, customer]);
    const interests = await vip.listVipInterests(id);
    expect(interests).toHaveLength(1);
    expect(interests[0]).toMatchObject({ customerId: customer, customerName: "Анна Иванова" });
    expect(new Date(interests[0].interestedAt).getTime()).not.toBeNaN();
    await getTestPool()!.query("UPDATE sebo.vip_interests SET withdrawn_at=now() WHERE preview_id=$1", [id]);
    expect(await vip.listVipInterests(id)).toEqual([]);
  });
});
