import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), log: vi.fn(), identity: vi.fn(), token: vi.fn() }));
vi.mock("@/lib/auth/config", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db/crm", () => ({ eventLoggen: mocks.log }));
vi.mock("@/lib/telegram/role-resolver", () => ({ resolveTelegramIdentity: mocks.identity }));
vi.mock("@/lib/telegram/webapp-auth", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/telegram/webapp-auth")>(), loadBotTokenForAuth: mocks.token,
}));
vi.mock("@/lib/utils/rate-limit", () => ({
  getClientIp: () => "127.0.0.1", rateLimitPruefen: () => ({ erlaubt: true }), tooManyRequestsResponse: vi.fn(),
}));
import { POST } from "@/app/api/visits/route";

const visitor = "6f49bce4-d7bb-4fb2-85d1-cf852038882a";
const session = "41987222-3bd1-4678-a6ac-32f1f13fbd12";
const payload = { path: "/katalog/clock", visitor_id: visitor, session_id: session };
function request(body: unknown = payload, headers: Record<string, string> = {}) {
  return new NextRequest("https://galerie.example/api/visits", { method: "POST", headers: {
    origin: "https://galerie.example", cookie: "vm_consent_analytics=1", "content-type": "application/json", ...headers,
  }, body: JSON.stringify(body) });
}
function signedData() {
  const p = new URLSearchParams({ user: JSON.stringify({ id: 42, username: "collector", first_name: "Ada" }), auth_date: String(Math.floor(Date.now() / 1000)) });
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const key = createHmac("sha256", "WebAppData").update("test-bot-token").digest();
  p.set("hash", createHmac("sha256", key).update(check).digest("hex"));
  return p.toString();
}
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue(null); mocks.log.mockResolvedValue(undefined); mocks.token.mockResolvedValue("test-bot-token"); mocks.identity.mockResolvedValue({ role: "guest" }); });

describe("visitor ingestion", () => {
  it("does not record without consent", async () => {
    expect(await (await POST(request(payload, { cookie: "" }))).json()).toEqual({ tracked: false });
    expect(mocks.log).not.toHaveBeenCalled(); expect(mocks.auth).not.toHaveBeenCalled();
  });
  it("rejects cross-site writes", async () => {
    expect((await POST(request(payload, { origin: "https://evil.test", "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect(mocks.log).not.toHaveBeenCalled();
  });
  it("ignores private pages", async () => {
    for (const path of ["/admin", "/kunde/profil", "/tg/orders", "/checkout"]) await POST(request({ ...payload, path }));
    expect(mocks.log).not.toHaveBeenCalled();
  });
  it("rejects attempted contact/customer injection", async () => {
    expect((await POST(request({ ...payload, customer_id: "victim", telegram_username: "victim" }))).status).toBe(400);
    expect(mocks.log).not.toHaveBeenCalled();
  });
  it("records a sanitized anonymous page view without query, fragment or raw referrer", async () => {
    expect((await POST(request({ ...payload, path: "/katalog/clock?email=secret#token", source: "https://instagram.com/post?secret=token" }))).status).toBe(200);
    expect(mocks.log).toHaveBeenCalledWith({ customer_id: undefined, typ: "page_viewed", quelle: "shop", daten: {
      path: "/katalog/clock", visitor_id: visitor, session_id: session, source: "instagram.com",
    } });
  });
  it("uses the authenticated customer rather than a browser-supplied customer ID", async () => {
    mocks.auth.mockResolvedValue({ user: { role: "customer", id: "actual-customer" } });
    await POST(request()); expect(mocks.log.mock.calls[0][0].customer_id).toBe("actual-customer");
  });
  it("excludes authenticated staff", async () => {
    mocks.auth.mockResolvedValue({ user: { role: "admin", id: "staff" } });
    await POST(request()); expect(mocks.log).not.toHaveBeenCalled();
  });
  it("verifies current Telegram initData before identifying a Mini App guest", async () => {
    await POST(request({ ...payload, path: "/tg", initData: signedData() }));
    expect(mocks.identity).toHaveBeenCalledWith(42, { throwOnError: true });
    expect(mocks.log.mock.calls[0][0]).toMatchObject({ quelle: "telegram", daten: { telegram_id: "42", telegram_username: "collector", telegram_name: "Ada" } });
    expect(JSON.stringify(mocks.log.mock.calls)).not.toContain("hash=");
    expect(mocks.auth).not.toHaveBeenCalled();
  });
  it("rejects invalid Telegram signatures and does not fall back to a web account", async () => {
    const response = await POST(request({ ...payload, path: "/tg", initData: signedData().replace("collector", "impostor") }));
    expect(response.status).toBe(401); expect(mocks.log).not.toHaveBeenCalled();
  });
  it("reports persistence failure explicitly without logging private input", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.log.mockRejectedValue(new Error("db down"));
    expect((await POST(request())).status).toBe(503);
    expect(spy).toHaveBeenCalledWith("[visits] recording unavailable"); spy.mockRestore();
  });
});
