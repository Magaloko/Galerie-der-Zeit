import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { __setPoolForTesting } from "@/lib/db";
import * as vip from "@/lib/db/vip";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/telegram/webapp-session", () => ({ getWebAppSession: session, clearWebAppSessionCookie: vi.fn() }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));
vi.mock("@/lib/storage/vip-private", () => ({ readVipImage: async () => new Uint8Array([1, 2, 3]) }));
vi.stubGlobal("React", React);

describe.skipIf(!testDbAvailable())("VIP customer access and interests", () => {
  let admin: string; let customer: string; let other: string; let preview: string; let image: string;
  const db = () => getTestPool()!;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  beforeEach(async () => {
    if (customer) await db().query("UPDATE sebo.customers SET telegram_chat_id=NULL WHERE id=$1", [customer]);
    admin = (await db().query("INSERT INTO sebo.benutzer (email,passwort_hash,telegram_chat_id) VALUES ($1,'test',$2) RETURNING id", [randomUUID() + "@test.invalid", Math.floor(Math.random() * 1e12)])).rows[0].id;
    customer = (await db().query("INSERT INTO sebo.customers (email,telegram_chat_id) VALUES ($1,123) RETURNING id", [randomUUID() + "@test.invalid"])).rows[0].id;
    other = (await db().query("INSERT INTO sebo.customers (email) VALUES ($1) RETURNING id", [randomUUID() + "@test.invalid"])).rows[0].id;
    await vip.setVipMembership(admin, customer, true);
    preview = await vip.createVipDraft(admin, `https://example.test/private-${randomUUID()}`);
    await vip.saveVipDraft(admin, preview, { title: `VIP vase ${preview}`, description: "Hand painted porcelain", vipPriceAmount: null, vipPriceCurrency: null, imageRightsConfirmed: true });
    image = await vip.addVipPreviewImage(preview, async () => ({ key: randomUUID(), contentType: "image/webp", size: 3 }));
    await vip.publishVipPreview(admin, preview);
    session.mockResolvedValue({ role: "customer", subjectId: customer, tgId: 123 });
  });
  const interests = async () => (await db().query("SELECT * FROM sebo.vip_interests WHERE preview_id=$1", [preview])).rows;
  async function action(active = true) {
    const { setVipInterestAction } = await import("@/app/(telegram)/tg/vip/actions");
    return setVipInterestAction(preview, active);
  }
  async function html() {
    const { default: Page } = await import("@/app/(telegram)/tg/vip/page");
    return renderToStaticMarkup(await Page());
  }
  async function identity() {
    const { GET } = await import("@/app/api/telegram/whoami/route");
    return (await GET(new NextRequest("https://app.test/api/telegram/whoami"))).json();
  }
  async function bytes() {
    const { GET, HEAD } = await import("@/app/api/telegram/vip/images/[id]/route");
    const req = new Request(`https://app.test/api/telegram/vip/images/${image}`);
    const context = { params: Promise.resolve({ id: image }) };
    return [await GET(req, context), await HEAD(req, context)];
  }
  it("deduplicates concurrent clicks, retracts and restores the same history row without a price", async () => {
    expect(typeof vip.setVipInterest).toBe("function");
    await Promise.all([vip.setVipInterest(customer, preview, true, 123), vip.setVipInterest(customer, preview, true, 123)]);
    const [first] = await interests();
    expect(await interests()).toHaveLength(1); expect(first.withdrawn_at).toBeNull();
    await vip.setVipInterest(customer, preview, false, 123);
    const [withdrawn] = await interests(); expect(withdrawn.withdrawn_at).toBeInstanceOf(Date);
    await vip.setVipInterest(customer, preview, false, 123);
    expect((await interests())[0].withdrawn_at).toEqual(withdrawn.withdrawn_at);
    await vip.setVipInterest(customer, preview, true, 123);
    expect(await interests()).toHaveLength(1);
    expect((await interests())[0]).toMatchObject({ id: first.id, withdrawn_at: null });
  });
  it("binds interest exclusively to the authenticated customer and rejects malformed requests", async () => {
    expect(await action()).toEqual({ ok: true });
    expect((await interests())[0].customer_id).toBe(customer);
    const { setVipInterestAction } = await import("@/app/(telegram)/tg/vip/actions");
    expect((await setVipInterestAction(preview, other as unknown as boolean)).ok).toBe(false);
    expect((await setVipInterestAction("not-a-uuid", true)).ok).toBe(false);
    expect(await interests()).toHaveLength(1);
  });
  it("renders public cards with and without price and a nonbinding interest button", async () => {
    for (const priced of [false, true]) {
      if (priced) await db().query("UPDATE sebo.vip_previews SET vip_price_amount=123.45,vip_price_currency='EUR' WHERE id=$1", [preview]);
      const result = await html();
      expect(result).toContain("VIP vase"); expect(result).toContain("Интересно");
      expect(result).toContain("не является заказом или бронированием");
      expect(result).not.toMatch(/private-|example\.test|source_url|source_platform|interne_notiz|reviewToken/);
      if (priced) expect(result).toContain("123,45");
    }
  });
  it.each(["guest", "ordinary", "revoked", "foreign", "unbound"])("denies direct feed, image and action access to %s", async reason => {
    if (reason === "guest") session.mockResolvedValue(null);
    if (reason === "ordinary") await db().query("DELETE FROM sebo.vip_memberships WHERE customer_id=$1", [customer]);
    if (reason === "revoked") await vip.setVipMembership(admin, customer, false);
    if (reason === "foreign") session.mockResolvedValue({ role: "customer", subjectId: customer, tgId: 999 });
    if (reason === "unbound") await db().query("UPDATE sebo.customers SET telegram_chat_id=NULL WHERE id=$1", [customer]);
    expect(await html()).not.toContain(`VIP vase ${preview}`);
    expect((await action()).ok).toBe(false); expect(await interests()).toEqual([]);
    for (const response of await bytes()) expect(response.status).toBe(403);
    expect((await identity()).vip ?? false).toBe(false);
  });
  it("rechecks membership at the DB mutation boundary", async () => {
    await vip.setVipMembership(admin, customer, false);
    await expect(vip.setVipInterest(customer, preview, true, 123)).rejects.toThrow();
    expect(await interests()).toEqual([]);
  });
  it.each(["draft", "withdrawn"])("rejects interest and images after a card becomes %s, preserving history", async status => {
    await action();
    await db().query("UPDATE sebo.vip_previews SET status=$2 WHERE id=$1", [preview, status]);
    expect((await action()).ok).toBe(false);
    expect(await html()).not.toContain(`VIP vase ${preview}`);
    for (const response of await bytes()) expect(response.status).toBe(404);
    expect(await interests()).toHaveLength(1);
  });
  it("only exposes the VIP flag after live Telegram binding and active membership", async () => {
    expect(await identity()).toMatchObject({ role: "customer", vip: true, user: { id: customer } });
    session.mockResolvedValue({ role: "customer", subjectId: customer });
    expect(await identity()).toMatchObject({ role: "guest" });
  });
  it.each(["rejected", "purchased", "received"])("excludes sourcing state %s from feed, images and mutations", async status => {
    const source = (await db().query(`INSERT INTO sebo.sourcing_candidates
      (source_platform,source_url,titel,asking_price,asking_currency,asking_rate_to_kzt,
       shipping_currency,shipping_rate_to_kzt,estimated_sale_price,sale_currency,sale_rate_to_kzt,status)
      VALUES ('sonst','https://example.test/secret','Internal',1,'EUR',1,'EUR',1,2,'EUR',1,$1) RETURNING id`, [status])).rows[0].id;
    await db().query("UPDATE sebo.vip_previews SET sourcing_candidate_id=$2 WHERE id=$1", [preview, source]);
    expect((await action()).ok).toBe(false);
    expect(await interests()).toEqual([]);
    expect(await html()).not.toContain(`VIP vase ${preview}`);
    for (const response of await bytes()) expect(response.status).toBe(404);
  });
  it("rechecks visibility after waiting behind a concurrent withdrawal", async () => {
    const blocker = await db().connect();
    let mutation: Promise<boolean> | undefined;
    try {
      await blocker.query("BEGIN");
      const pid = (await blocker.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      await blocker.query("UPDATE sebo.vip_previews SET status='withdrawn' WHERE id=$1", [preview]);
      mutation = vip.setVipInterest(customer, preview, true, 123).then(() => true, () => false);
      // Observe an actual blocked backend, not just a promise scheduled nearby.
      await vi.waitFor(async () => {
        const waiting = await db().query("SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))", [pid]);
        expect(waiting.rows.length).toBeGreaterThan(0);
      });
      await blocker.query("COMMIT");
      expect(await mutation).toBe(false);
      expect(await interests()).toEqual([]);
    } finally {
      await blocker.query("ROLLBACK"); blocker.release(); await mutation;
    }
  });
  it("admin membership action requires a live admin and only grants Telegram-linked accounts", async () => {
    const { setVipMembershipAction } = await import("@/app/(telegram)/tg/admin/kunden/[id]/vip-actions");
    expect((await setVipMembershipAction(other, true)).ok).toBe(false);
    const row = (await db().query("SELECT telegram_chat_id FROM sebo.benutzer WHERE id=$1", [admin])).rows[0];
    session.mockResolvedValue({ role: "admin", subjectId: admin, tgId: Number(row.telegram_chat_id) });
    expect((await setVipMembershipAction(other, true)).ok).toBe(false);
    expect((await setVipMembershipAction(customer, false)).ok).toBe(true);
    expect((await db().query("SELECT revoked_at FROM sebo.vip_memberships WHERE customer_id=$1", [customer])).rows[0].revoked_at).toBeInstanceOf(Date);
    expect((await setVipMembershipAction(customer, true)).ok).toBe(true);
    expect((await db().query("SELECT granted_by, revoked_at FROM sebo.vip_memberships WHERE customer_id=$1", [customer])).rows[0]).toEqual({ granted_by: admin, revoked_at: null });
  });
  it.each([true, false])("rejects Telegram A's waiting interest action after relink to B (active=%s)", async active => {
    if (!active) expect(await action(true)).toEqual({ ok: true });
    const before = await interests();
    const blocker = await db().connect();
    let mutation: ReturnType<typeof action> | undefined;
    try {
      await blocker.query("BEGIN");
      const pid = (await blocker.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      await blocker.query("UPDATE sebo.customers SET telegram_chat_id=456 WHERE id=$1", [customer]);
      // The gate still sees committed A=123. The mutation waits behind B's
      // uncommitted update and must recheck that exact authenticated identity.
      mutation = action(active);
      await vi.waitFor(async () => {
        const waiting = await db().query("SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))", [pid]);
        expect(waiting.rows.length).toBeGreaterThan(0);
      });
      await blocker.query("COMMIT");
      expect((await mutation).ok).toBe(false);
      expect(await interests()).toEqual(before);
      session.mockResolvedValue({ role: "customer", subjectId: customer, tgId: 456 });
      expect(await action(active)).toEqual({ ok: true });
      expect((await interests())[0].withdrawn_at === null).toBe(active);
    } finally {
      await blocker.query("ROLLBACK"); blocker.release(); await mutation;
    }
  });
});
