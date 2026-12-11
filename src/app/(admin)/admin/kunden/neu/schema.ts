import { z } from "zod";

/** Validierung für das „Kunde anlegen"-Formular. Pur (kein "use server") → testbar. */
export const KundeAnlegenSchema = z.object({
  email:         z.string().trim().email("Некорректный e-mail").toLowerCase(),
  vorname:       z.string().trim().optional(),
  nachname:      z.string().trim().optional(),
  telefon:       z.string().trim().optional(),
  customer_type: z.enum(["b2c", "b2b"]),
  company_name:  z.string().trim().optional(),
  ust_id:        z.string().trim().optional(),
  notiz:         z.string().trim().optional(),
  einladen:      z.boolean(),
}).refine(
  d => d.customer_type !== "b2b" || !!(d.company_name && d.company_name.length > 0),
  { message: "Для B2B укажите название компании", path: ["company_name"] },
);

export type KundeAnlegenInput = z.infer<typeof KundeAnlegenSchema>;

/** FormData → Schema-Eingabe (Checkbox „on"→true). */
export function parseKundeForm(formData: FormData) {
  return KundeAnlegenSchema.safeParse({
    email:         formData.get("email") ?? "",
    vorname:       formData.get("vorname")      ?? undefined,
    nachname:      formData.get("nachname")     ?? undefined,
    telefon:       formData.get("telefon")      ?? undefined,
    customer_type: formData.get("customer_type") ?? "b2c",
    company_name:  formData.get("company_name") ?? undefined,
    ust_id:        formData.get("ust_id")       ?? undefined,
    notiz:         formData.get("notiz")        ?? undefined,
    einladen:      formData.get("einladen") === "on",
  });
}
