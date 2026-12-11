import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn(), limit: vi.fn(), completion: vi.fn() }));
vi.mock("@/lib/db", () => ({ query: m.query }));
vi.mock("@/lib/telegram/client", () => ({ sendMessage: m.send }));
vi.mock("@/lib/utils/rate-limit", () => ({ rateLimitAsync: m.limit }));
vi.mock("@/lib/ai/deepseek-client", () => ({ DEEPSEEK_MODEL: "test", getDeepseekClient: async () => ({ chat: { completions: { create: m.completion } } }) }));
import { handleContentAgent } from "@/lib/telegram/content-agent";

const context = { adminId: "admin", chatId: 1, botToken: "token", messageId: 42, text: "Идеи" };
beforeEach(() => { vi.resetAllMocks(); m.send.mockResolvedValue({}); m.limit.mockResolvedValue({ erlaubt: true }); });
afterEach(() => { vi.unstubAllEnvs(); });

describe("content agent", () => {
  it("does not consume messages when the admin has not enabled the conversation", async () => {
    m.query.mockResolvedValueOnce({ rows: [] });
    expect(await handleContentAgent(context)).toBe(false);
    expect(m.completion).not.toHaveBeenCalled();
  });
  it("enables the explicitly requested conversation", async () => {
    m.query.mockResolvedValueOnce({ rows: [] });
    expect(await handleContentAgent({ ...context, text: "/content" })).toBe(true);
    expect(m.query.mock.calls[0][1]).toEqual(["admin", true]);
  });
  it("limits a test report to the requesting admin", async () => {
    vi.stubEnv("APIFY_TOKEN", "configured"); vi.stubEnv("APIFY_TASK_ID", "task");
    m.query.mockResolvedValueOnce({ rows: [] });
    expect(await handleContentAgent({ ...context, text: "/content_test Кольца" })).toBe(true);
    expect(m.query.mock.calls[0][1]).toEqual(["admin", 42, "Кольца", "admin"]);
    expect(m.send.mock.calls[0][2]).toContain("только вам");
  });
  it("does not call the model twice for a retried Telegram message", async () => {
    m.query.mockResolvedValueOnce({ rows: [{ active: true }] }).mockResolvedValueOnce({ rows: [] });
    expect(await handleContentAgent(context)).toBe(true);
    expect(m.completion).not.toHaveBeenCalled();
  });
  it("sends only the current admin's bounded history to the model", async () => {
    m.query.mockResolvedValueOnce({ rows: [{ active: true }] }).mockResolvedValueOnce({ rows: [{ id: 1 }] })
      .mockResolvedValueOnce({ rows: [{ role: "user", content: "Идеи" }] }).mockResolvedValueOnce({ rows: [] });
    m.completion.mockResolvedValue({ choices: [{ message: { content: "Идея" } }] });
    expect(await handleContentAgent(context)).toBe(true);
    expect(m.query.mock.calls[2][1]).toEqual(["admin"]);
    expect(m.send).toHaveBeenCalledWith("token", 1, "Идея");
  });
});
