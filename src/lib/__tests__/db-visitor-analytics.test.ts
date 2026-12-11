import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import { loadVisitorAnalytics, loadYesterdayVisitorStats } from "../db/visitor-analytics";

describe.skipIf(!testDbAvailable())("visitor analytics (PostgreSQL)", () => {
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(getTestPool()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  it("counts local calendar days, distinct visitors, missing sessions and bot starts separately", async () => {
    const db = getTestPool()!;
    await db.query("DELETE FROM sebo.crm_events");
    const at = `(((now() AT TIME ZONE 'Asia/Almaty')::date - 1)::timestamp + interval '1 minute') AT TIME ZONE 'Asia/Almaty'`;
    for (const [typ, quelle, daten] of [
      ["page_viewed", "shop", { path: "/katalog", visitor_id: "guest-a", session_id: "session-a", source: "instagram.com", telegram_username: "untrusted" }],
      ["page_viewed", "shop", { path: "/katalog", visitor_id: "guest-a", session_id: "session-a" }],
      ["page_viewed", "telegram", { path: "/tg", visitor_id: "guest-b", telegram_username: "verified_nick", telegram_name: "Verified Guest", telegram_id: "999", private_token: "SECRET" }],
      ["page_viewed", "telegram", { path: "/tg", visitor_id: "guest-other-device", telegram_username: "verified_nick", telegram_id: "999" }],
      ["page_viewed", "shop", { path: "/" }],
      ["bot_started", "telegram", { telegram_id: "999", telegram_username: "verified_nick" }],
      ["bot_started", "shop", { telegram_username: "forged_bot" }],
    ] as const) await db.query(`INSERT INTO sebo.crm_events (typ,quelle,daten,erstellt_am) VALUES ($1,$2,$3,${at})`, [typ, quelle, JSON.stringify(daten)]);
    const report = await loadVisitorAnalytics();
    expect(report.daily).toHaveLength(30);
    expect(report.daily.filter(d => d.views > 0)).toHaveLength(1);
    expect(report.totals).toEqual({ views: 5, visitors: 2, sessions: 1, bot_starts: 1 });
    expect(await loadYesterdayVisitorStats()).toEqual(report.totals);
    expect(report.pages.find(p => p.path === "/katalog")).toEqual({ path: "/katalog", views: 2 });
    expect(report.channels.find(c => c.channel === "telegram")).toMatchObject({ views: 2, visitors: 1 });
    expect(report.recent.find(r => r.channel === "shop")?.username).toBeNull();
    expect(report.recent.find(r => r.channel === "telegram")?.username).toBe("verified_nick");
    expect(report.recent.find(r => r.name === "Verified Guest")?.username).toBe("verified_nick");
    expect(report.recent.every(r => r.phone === null)).toBe(true);
    expect(JSON.stringify(report)).not.toMatch(/SECRET|private_token|forged_bot|untrusted/);
  });
  it("joins only authenticated customers and bounds recent output", async () => {
    const db = getTestPool()!;
    await db.query("DELETE FROM sebo.crm_events");
    const customer = (await db.query(`INSERT INTO sebo.customers (email,vorname,nachname,telefon,telegram_username)
      VALUES ('visitor-report@example.test','Анна','Тест','+77000000000','customer_nick') RETURNING id`)).rows[0].id;
    for (let i=0;i<45;i++) await db.query(`INSERT INTO sebo.crm_events (typ,quelle,customer_id,daten) VALUES
      ('page_viewed','shop',$1,$2)`, [i<2 ? customer : null, JSON.stringify({ path: "/", visitor_id: i<2 ? `device-${i}` : customer, session_id: `s-${i}`, telegram_id: "123" })]);
    const report = await loadVisitorAnalytics(7);
    expect(report.daily).toHaveLength(7);
    expect(report.recent).toHaveLength(40);
    expect(report.recent.every(r => r.phone === null && r.username === null && r.name === null)).toBe(true);
    // Separate authenticated devices count as the same client.
    await db.query("DELETE FROM sebo.crm_events WHERE customer_id IS NULL");
    const known = await loadVisitorAnalytics(7);
    expect(known.totals.visitors).toBe(1);
    expect(known.recent[0]).toMatchObject({ name: "Анна Тест", phone: "+77000000000", username: "customer_nick" });
  });
});
