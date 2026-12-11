import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { __setPoolForTesting } from "@/lib/db";
import { addVipPreviewImage, getVipImageKey, isVipImageUnreferenced } from "@/lib/db/vip";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";

describe.skipIf(!testDbAvailable())("VIP image transactions", () => {
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(getTestPool()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function preview() {
    const id = randomUUID();
    await getTestPool()!.query(`INSERT INTO sebo.vip_previews (id, source_url, source_platform, title, status)
      VALUES ($1, $2, 'sonst', 'Preview', 'visible')`, [id, `https://example.test/${id}`]);
    return id;
  }
  it("demotes a visible preview and prevents customer access until republished", async () => {
    const id = await preview(); const key = `vip/${id}/${randomUUID()}.webp`;
    const imageId = await addVipPreviewImage(id, async () => ({ key, contentType: "image/webp", size: 3 }));
    expect((await getTestPool()!.query("SELECT status FROM sebo.vip_previews WHERE id = $1", [id])).rows[0].status).toBe("draft");
    expect(await getVipImageKey(imageId, false)).toBeNull();
    expect(await getVipImageKey(imageId, true)).toBe(key);
    expect(await isVipImageUnreferenced(id, key)).toBe(false);
    expect(await isVipImageUnreferenced(id, `vip/${id}/${randomUUID()}.webp`)).toBe(true);
    await getTestPool()!.query("UPDATE sebo.vip_previews SET status = 'visible' WHERE id = $1", [id]);
    expect(await getVipImageKey(imageId, false)).toBe(key);
  });
  it("serializes parallel uploads so exactly ten image rows can commit", async () => {
    const id = await preview();
    const results = await Promise.allSettled(Array.from({ length: 11 }, () => addVipPreviewImage(id, async () => ({
      key: `vip/${id}/${randomUUID()}.webp`, contentType: "image/webp", size: 3,
    }))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(10);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const rows = (await getTestPool()!.query("SELECT sort_order FROM sebo.vip_preview_images WHERE preview_id = $1 ORDER BY sort_order", [id])).rows;
    expect(rows.map((row) => row.sort_order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("rolls back demotion and row insert together when image persistence fails", async () => {
    const id = await preview();
    await expect(addVipPreviewImage(id, async () => ({ key: `vip/${id}/${randomUUID()}.webp`, contentType: "image/webp", size: 0 }))).rejects.toThrow();
    expect((await getTestPool()!.query("SELECT status FROM sebo.vip_previews WHERE id = $1", [id])).rows[0].status).toBe("visible");
    expect((await getTestPool()!.query("SELECT id FROM sebo.vip_preview_images WHERE preview_id = $1", [id])).rows).toHaveLength(0);
  });
});
