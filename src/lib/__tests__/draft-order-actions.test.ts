import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  draftOrderStatusSetzen: vi.fn(),
  auditLog: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/config", () => ({ requireAdminSession: mocks.requireAdminSession }));
vi.mock("@/lib/db/audit-log", () => ({ auditLog: mocks.auditLog }));
vi.mock("@/lib/module-base-server", () => ({ getModuleBase: vi.fn().mockResolvedValue("/admin") }));
vi.mock("@/lib/db/draft-orders", () => ({
  draftOrderErstellen: vi.fn(),
  draftOrderZuOrder: vi.fn(),
  draftOrderStatusSetzen: mocks.draftOrderStatusSetzen,
}));

import { draftOrderStornierenAction } from "../../app/(admin)/admin/bestellungen/actions";

describe("draftOrderStornierenAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdminSession.mockResolvedValue({ user: { id: "admin-1", email: "admin@test.kz" } });
  });

  it("liefert einen stale Statuskonflikt als ActionResult statt die Exception weiterzuwerfen", async () => {
    mocks.draftOrderStatusSetzen.mockRejectedValue(
      new Error("Ungültiger Draft-Statusübergang: converted → cancelled"),
    );

    await expect(draftOrderStornierenAction("draft-1")).resolves.toEqual({
      ok: false,
      error: "Ungültiger Draft-Statusübergang: converted → cancelled",
    });
    expect(mocks.auditLog).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
