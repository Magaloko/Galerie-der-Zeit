import { linksConfig, type BioLink } from "@/config/links";

export const bioContactIds = ["whatsapp", "telegram-bot", "telegram-channel", "website", "email"] as const;
export type BioContactId = typeof bioContactIds[number];
export type BioContacts = Record<BioContactId, string>;

export function defaultBioContacts(): BioContacts {
  return Object.fromEntries(bioContactIds.map(id => [id, linksConfig.find(link => link.id === id)?.url ?? ""])) as BioContacts;
}

export function validateBioContacts(input: Record<string, unknown>): BioContacts | null {
  const out = {} as BioContacts;
  for (const id of bioContactIds) {
    if (typeof input[id] !== "string") return null;
    let value = (input[id] as string).trim();
    if (value.length > 500) return null;
    if (id === "whatsapp" && /^\+?[\d\s()-]+$/.test(value)) value = `https://wa.me/${value.replace(/\D/g, "")}`;
    if (value) {
      if (id === "whatsapp" && !/^https:\/\/wa\.me\/[1-9]\d{8,14}$/.test(value)) return null;
      if ((id === "telegram-bot" || id === "telegram-channel") && !/^https:\/\/t\.me\/[a-zA-Z0-9_]{5,32}$/.test(value)) return null;
      if (id === "email" && !/^mailto:[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(value)) return null;
      if (id === "website") {
        if (/^\/(?!\/)[^\\\s]*$/.test(value)) { /* local path */ }
        else { try { const url = new URL(value); if (url.protocol !== "https:" || url.username || url.password) return null; } catch { return null; } }
      }
    }
    out[id] = value;
  }
  return out;
}

export function bioLinksWithContacts(contacts: BioContacts): BioLink[] {
  return linksConfig.map(link => bioContactIds.includes(link.id as BioContactId)
    ? { ...link, url: contacts[link.id as BioContactId] }
    : link);
}
