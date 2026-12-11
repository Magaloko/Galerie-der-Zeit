/**
 * Async Server Wrapper für <Footer />.
 * Lädt Dictionary + Kontakt-Kanäle serverseitig.
 */
import { Footer } from "./footer";
import { getDictionary } from "@/i18n";
import { kontaktKanaeleLaden } from "@/lib/db/kontakt-kanaele";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";

export async function SiteFooter() {
  const [{ t }, kontakt, settings] = await Promise.all([
    getDictionary(),
    kontaktKanaeleLaden(),
    systemEinstellungenLaden(),
  ]);
  return (
    <Footer
      t={t}
      kontakt={kontakt}
      kontaktEmail={settings.firma_email}
      jahr={new Date().getFullYear()}
    />
  );
}
