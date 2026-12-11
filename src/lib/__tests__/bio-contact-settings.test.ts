import { beforeEach, describe, expect, it, vi } from "vitest";
import { bioLinksWithContacts, defaultBioContacts, validateBioContacts } from "@/lib/bio-contact";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), save: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/auth/config", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db/bio-contact", () => ({ saveBioContacts: mocks.save }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

describe("bio contact settings", () => {
  beforeEach(() => vi.resetAllMocks());

  it("uses only the approved WhatsApp destination and hides cleared fields", () => {
    const contacts = defaultBioContacts();
    expect(contacts.whatsapp).toBe("https://wa.me/436781228875");
    const links = bioLinksWithContacts({ ...contacts, whatsapp: "" });
    expect(links.find(link => link.id === "whatsapp")?.url).toBe("");
  });

  it("rejects unsafe and malformed destinations", () => {
    const valid = defaultBioContacts();
    expect(validateBioContacts(valid)).toEqual(valid);
    expect(validateBioContacts({ ...valid, whatsapp: "+43 678 1228875" })?.whatsapp).toBe("https://wa.me/436781228875");
    expect(validateBioContacts({ ...valid, whatsapp: "https://wa.me/123?text=x" })).toBeNull();
    expect(validateBioContacts({ ...valid, website: "//evil.example" })).toBeNull();
    expect(validateBioContacts({ ...valid, email: "mailto:a@example.com?bcc=x" })).toBeNull();
  });

  it("requires an administrator and saves validated settings", async () => {
    const { saveBioContactsAction } = await import("@/app/(admin)/admin/einstellungen/links/actions");
    const data = new FormData();
    for (const [key, value] of Object.entries(defaultBioContacts())) data.set(key, value);
    mocks.auth.mockResolvedValue({ user: { role: "customer" } });
    expect(await saveBioContactsAction(null, data)).toEqual({ error: "Нет прав" });
    expect(mocks.save).not.toHaveBeenCalled();
    mocks.auth.mockResolvedValue({ user: { role: "admin" } });
    expect(await saveBioContactsAction(null, data)).toEqual({ ok: true });
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(mocks.revalidate).toHaveBeenCalledWith("/links");
  });
});
