"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import {
  heroAnlegen, heroAktualisieren, heroLoeschen, heroPositionenSetzen,
  setHeroVariant, setSpotlightConfig,
} from "@/lib/db/heros";
import type { HeroInput, HeroVariant, SpotlightConfig } from "@/lib/db/heros";

async function guard(): Promise<void> {
  const session = await requireAdminSession();
  if (!session) throw new Error("Нет прав");
}

function revalidate() {
  revalidatePath("/admin/heros");
  revalidatePath("/app/heros");
  revalidatePath("/");
}

/** Neuen Hero anlegen. Gibt die neue ID zurück. */
export async function heroAnlegenAction(
  _prev: { fehler?: string; id?: number } | null,
  _formData: FormData,
): Promise<{ fehler?: string; id?: number }> {
  await guard();
  try {
    const hero = await heroAnlegen({ name: "Новый герой", hintergrund_url: "" });
    revalidate();
    return { id: hero.id };
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Hero-Daten speichern. */
export async function heroSpeichernAction(
  id: number,
  data: Partial<HeroInput>,
): Promise<{ fehler?: string }> {
  await guard();
  try {
    await heroAktualisieren(id, data);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Hero löschen. */
export async function heroLoeschenAction(id: number): Promise<{ fehler?: string }> {
  await guard();
  try {
    await heroLoeschen(id);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Startseiten-Hero-Variante setzen (Slider/Spotlight/Aus). */
export async function heroVarianteSetzenAction(
  variant: HeroVariant,
): Promise<{ fehler?: string }> {
  await guard();
  try {
    await setHeroVariant(variant);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** HeroLogoSpotlight-Konfiguration speichern (Text/CTAs/Logo-Größe). */
export async function spotlightConfigSetzenAction(
  config: Partial<SpotlightConfig>,
): Promise<{ fehler?: string }> {
  await guard();
  try {
    await setSpotlightConfig(config);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Drag-Reorder: neue Reihenfolge als Array von IDs. */
export async function heroReorderAction(ids: number[]): Promise<{ fehler?: string }> {
  await guard();
  try {
    await heroPositionenSetzen(ids);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Bild/Video-Upload für Hero-Hintergrund. */
export async function heroBildUploadAction(
  formData: FormData,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  await guard();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Нет файла" };
  try {
    const { bildVerarbeiten } = await import("@/lib/storage/upload");
    const bild = await bildVerarbeiten(file);
    return { ok: true, url: bild.url };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка загрузки" };
  }
}
