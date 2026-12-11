"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import {
  attributErstellen, attributAktualisieren, attributLoeschen,
  type KategorieAttributInput, type KategorieAttributTyp, type KategorieAttributOption,
} from "@/lib/db/kategorie-attribute";

export type AttributResult = { ok: true } | { ok: false; error: string };

const TYPEN: KategorieAttributTyp[] = ["text", "number", "select", "multiselect", "boolean"];

/** key aus Label ableiten (lateinische Zeichen/Ziffern), sonst stabiler Fallback. */
function keyAus(label: string, vorgabe?: string): string {
  const base = (vorgabe || label || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return base || `attr_${Date.now().toString(36)}`;
}

function sanitize(input: Partial<KategorieAttributInput> & { label?: string }): KategorieAttributInput | null {
  const label = String(input.label ?? "").trim();
  if (label.length < 1) return null;
  const typ = (input.typ && TYPEN.includes(input.typ) ? input.typ : "text") as KategorieAttributTyp;
  let optionen: KategorieAttributOption[] | null = null;
  if ((typ === "select" || typ === "multiselect") && Array.isArray(input.optionen)) {
    optionen = input.optionen
      .map(o => ({ value: String(o.value ?? o.label ?? "").trim(), label: String(o.label ?? o.value ?? "").trim() }))
      .filter(o => o.value.length > 0);
  }
  return {
    attribut_key: keyAus(label, input.attribut_key),
    label,
    typ,
    einheit:    input.einheit ? String(input.einheit).slice(0, 16) : null,
    pflicht:    !!input.pflicht,
    optionen,
    sortierung: Number.isFinite(input.sortierung) ? Math.trunc(input.sortierung as number) : 0,
    aktiv:      input.aktiv === undefined ? true : !!input.aktiv,
  };
}

export async function attributErstellenAction(
  kategorieId: number, input: Partial<KategorieAttributInput>,
): Promise<AttributResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const clean = sanitize(input);
  if (!clean) return { ok: false, error: "Название обязательно" };
  try {
    await attributErstellen(kategorieId, clean);
    revalidatePath(`/admin/kategorien/${kategorieId}`);
    revalidatePath(`/app/kategorien/${kategorieId}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && /duplicate/i.test(e.message)) return { ok: false, error: "Такой ключ уже существует" };
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка" };
  }
}

export async function attributAktualisierenAction(
  id: number, kategorieId: number, input: Partial<KategorieAttributInput>,
): Promise<AttributResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const clean = sanitize(input);
  if (!clean) return { ok: false, error: "Название обязательно" };
  try {
    await attributAktualisieren(id, clean);
    revalidatePath(`/admin/kategorien/${kategorieId}`);
    revalidatePath(`/app/kategorien/${kategorieId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка" };
  }
}

export async function attributLoeschenAction(id: number, kategorieId: number): Promise<AttributResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  await attributLoeschen(id);
  revalidatePath(`/admin/kategorien/${kategorieId}`);
  revalidatePath(`/app/kategorien/${kategorieId}`);
  return { ok: true };
}
