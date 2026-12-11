import { query } from "./index";
import { defaultBioContacts, validateBioContacts, type BioContacts } from "@/lib/bio-contact";

const KEY = "bio_page_contacts_v1";

export async function loadBioContacts(): Promise<BioContacts> {
  const result = await query<{ wert: string }>("SELECT wert FROM sebo.affiliate_einstellungen WHERE schluessel = $1", [KEY]);
  if (!result.rows[0]) return defaultBioContacts();
  const parsed: unknown = JSON.parse(result.rows[0].wert);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid bio contact settings");
  const contacts = validateBioContacts(parsed as Record<string, unknown>);
  if (!contacts) throw new Error("Invalid bio contact settings");
  return contacts;
}

export async function saveBioContacts(contacts: BioContacts): Promise<void> {
  await query(`INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, beschreibung, aktualisiert_am)
    VALUES ($1, $2, $3, now()) ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, aktualisiert_am = now()`,
  [KEY, JSON.stringify(contacts), "Kontaktdaten der Linkseite"]);
}
