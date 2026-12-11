import { loadBioContacts } from "@/lib/db/bio-contact";
import { ContactsForm } from "./contacts-form";

export const dynamic = "force-dynamic";

export default async function BioContactSettingsPage() {
  const contacts = await loadBioContacts().catch(() => null);
  return <div className="space-y-5 max-w-2xl">
    <h1 className="text-2xl">Контакты страницы ссылок</h1>
    {contacts ? <ContactsForm contacts={contacts} /> : <p role="alert">Не удалось загрузить контакты. Обновите страницу.</p>}
  </div>;
}
