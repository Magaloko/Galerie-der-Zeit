import { beforeEach, expect, it, vi } from "vitest";
const query = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ query }));
vi.mock("@/lib/db/customer-telegram", () => ({ customerByTelegramChatId: vi.fn() }));
import { benutzerByTelegramChatId, resolveTelegramIdentity } from "../telegram/role-resolver";
beforeEach(() => { query.mockReset(); });
it("propagates failed admin classification for analytics rather than identifying staff as guests", async () => {
  query.mockRejectedValue(new Error("db unavailable"));
  await expect(benutzerByTelegramChatId(42, { throwOnError: true })).rejects.toThrow("db unavailable");
  await expect(resolveTelegramIdentity(42, { throwOnError: true })).rejects.toThrow("db unavailable");
});
