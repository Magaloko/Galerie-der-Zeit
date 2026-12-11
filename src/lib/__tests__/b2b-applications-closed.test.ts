import { describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/customers", () => ({ customerErstellenWennNeu: create, customerByEmail: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/db/customer-auth", () => ({ emailConfirmationTokenSetzen: vi.fn().mockResolvedValue("test-token") }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn().mockResolvedValue("hash") } }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((path: string) => { throw new Error(path); }) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }));

describe("closed B2B applications", () => {
  it("rejects company registration before any account is created", async () => {
    const { customerRegistrierenAction } = await import("@/app/kunde/registrieren/actions");
    const form = new FormData();
    form.set("tab", "business");
    expect(await customerRegistrierenAction(null, form)).toEqual({ fehler: "Приём заявок компаний временно закрыт." });
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects applications from existing accounts", async () => {
    const { b2bAntragStellenAction } = await import("@/app/kunde/b2b/actions");
    expect(await b2bAntragStellenAction(null, new FormData())).toEqual({ fehler: "Приём заявок компаний временно закрыт." });
  });

  it("keeps ordinary customer registration available", async () => {
    const { customerRegistrierenAction } = await import("@/app/kunde/registrieren/actions");
    create.mockResolvedValue({ id: "customer", email: "test@example.com", vorname: "Anna", nachname: "Test" });
    const form = new FormData();
    for (const [key, value] of Object.entries({ tab: "privat", vorname: "Anna", nachname: "Test", email: "test@example.com", passwort: "password123", passwort_wdh: "password123", agb_akzeptiert: "on" })) form.set(key, value);
    await expect(customerRegistrierenAction(null, form)).rejects.toThrow("/kunde/registrieren/erfolg?tab=privat");
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ customer_type: "b2c" }));
  });
});
