import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { __setPoolForTesting } from "@/lib/db";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import * as actions from "@/app/(telegram)/tg/admin/vip/actions";
const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/telegram/webapp-session", () => ({ getWebAppSession: session }));
vi.mock("@/lib/storage/vip-private", () => ({ deleteVipImage: vi.fn() }));

describe.skipIf(!testDbAvailable())("VIP admin actions authorization", () => {
  let admin: string;
  beforeAll(async () => {
    await setupTestSchema(); __setPoolForTesting(getTestPool());
    admin = (await getTestPool()!.query("INSERT INTO sebo.benutzer (email, passwort_hash, telegram_chat_id) VALUES ('actions@test.invalid', 'test', 777) RETURNING id")).rows[0].id;
  }, 60000);
  beforeEach(() => session.mockResolvedValue({ role: "admin", subjectId: admin, tgId: 999 }));
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  const input = { title: "Ваза", description: "Описание", vipPriceAmount: null, vipPriceCurrency: null, imageRightsConfirmed: false };
  it.each(["create", "save", "publish", "withdraw", "channel", "reorder", "delete", "task", "product", "images"] as const)("rejects %s for a foreign Telegram session", async operation => {
    const id = randomUUID();
    const calls = {
      create: () => actions.createVipDraftAction("https://example.test/item"),
      save: () => actions.saveVipDraftAction(id, input),
      publish: () => actions.publishVipPreviewAction(id, "a".repeat(64)),
      withdraw: () => actions.withdrawVipPreviewAction(id),
      channel: () => actions.postVipPreviewToChannelAction(id),
      reorder: () => actions.reorderVipImagesAction(id, []),
      delete: () => actions.deleteVipImageAction(id, randomUUID()),
      task: () => actions.updateVipTaskAction({ id, status: 'erledigt', note: '', claim: true }),
      product: () => actions.vipToProductDraftAction(id),
      images: () => actions.releaseVipProductImagesAction(id, [randomUUID()]),
    };
    expect(await calls[operation]()).toEqual({ ok: false, error: "Нет доступа. Откройте приложение через Telegram с учётной записью администратора." });
    expect((await getTestPool()!.query("SELECT count(*)::int AS n FROM sebo.vip_previews")).rows[0].n).toBe(0);
  });
  it('refuses paid-order exports for a foreign Telegram binding', async () => {
    const { GET } = await import('@/app/api/telegram/admin/sales-export/route');
    expect((await GET()).status).toBe(403);
  });
  it("returns usable errors without SQL or internal paths", async () => {
    session.mockResolvedValue({ role: "admin", subjectId: admin, tgId: 777 });
    const invalid = await actions.createVipDraftAction("http://example.test");
    expect(invalid.ok).toBe(false); expect(invalid.error).toContain("HTTPS");
    const missing = await actions.saveVipDraftAction(randomUUID(), input);
    expect(missing.ok).toBe(false); expect(missing.error).not.toMatch(/SELECT|UPDATE|sebo|\/opt\//);
  });
  it("does not accept a publication request without a review token", async () => {
    session.mockResolvedValue({ role: "admin", subjectId: admin, tgId: 777 });
    const result = await actions.createVipDraftAction("https://example.test/token-required");
    await getTestPool()!.query("UPDATE sebo.vip_previews SET description='Ready', image_rights_confirmed=true WHERE id=$1", [result.id]);
    await getTestPool()!.query("INSERT INTO sebo.vip_preview_images (preview_id,object_key,mime_type,byte_size) VALUES ($1,$2,'image/webp',3)", [result.id, randomUUID()]);
    // Runtime requests may omit arguments despite TypeScript.
    expect((await actions.publishVipPreviewAction(result.id!, undefined as unknown as string)).ok).toBe(false);
  });
  it("uses the verified admin identity and leaves link-only creation as draft", async () => {
    session.mockResolvedValue({ role: "admin", subjectId: admin, tgId: 777 });
    const result = await actions.createVipDraftAction("https://example.test/real");
    expect(result.ok).toBe(true);
    const row = (await getTestPool()!.query("SELECT status, erstellt_von FROM sebo.vip_previews WHERE id=$1", [result.id])).rows[0];
    expect(row).toEqual({ status: "draft", erstellt_von: admin });
    expect((await actions.publishVipPreviewAction(result.id!, "a".repeat(64))).ok).toBe(false);
  });
});
