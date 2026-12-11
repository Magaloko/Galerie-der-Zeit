import { describe, it, expect } from "vitest";
import { KundeAnlegenSchema, parseKundeForm } from "@/app/(admin)/admin/kunden/neu/schema";

describe("KundeAnlegenSchema", () => {
  const b2c = { email: "a@b.com", customer_type: "b2c", einladen: false } as const;

  it("B2C nur mit E-Mail ist gültig", () => {
    expect(KundeAnlegenSchema.safeParse(b2c).success).toBe(true);
  });

  it("ungültige E-Mail → Fehler", () => {
    expect(KundeAnlegenSchema.safeParse({ ...b2c, email: "keine-mail" }).success).toBe(false);
  });

  it("E-Mail wird getrimmt + lowercased", () => {
    const r = KundeAnlegenSchema.safeParse({ ...b2c, email: "  A@B.COM " });
    expect(r.success && r.data.email).toBe("a@b.com");
  });

  it("B2B ohne Firmenname → Fehler", () => {
    const r = KundeAnlegenSchema.safeParse({ email: "a@b.com", customer_type: "b2b", einladen: false });
    expect(r.success).toBe(false);
  });

  it("B2B mit Firmenname → gültig", () => {
    const r = KundeAnlegenSchema.safeParse({
      email: "a@b.com", customer_type: "b2b", company_name: "ACME", einladen: false,
    });
    expect(r.success).toBe(true);
  });
});

describe("parseKundeForm", () => {
  function fd(entries: Record<string, string>): FormData {
    const f = new FormData();
    for (const [k, v] of Object.entries(entries)) f.set(k, v);
    return f;
  }

  it("einladen: 'on' → true", () => {
    const r = parseKundeForm(fd({ email: "a@b.com", customer_type: "b2c", einladen: "on" }));
    expect(r.success && r.data.einladen).toBe(true);
  });

  it("einladen: fehlt → false", () => {
    const r = parseKundeForm(fd({ email: "a@b.com", customer_type: "b2c" }));
    expect(r.success && r.data.einladen).toBe(false);
  });

  it("Default customer_type = b2c wenn leer", () => {
    const r = parseKundeForm(fd({ email: "a@b.com" }));
    expect(r.success && r.data.customer_type).toBe("b2c");
  });
});
