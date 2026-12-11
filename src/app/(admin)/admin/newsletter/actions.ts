"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getModuleBase } from "@/lib/module-base-server";
import { auth } from "@/lib/auth/config";
import {
  newsletterErstellen, newsletterAktualisieren, newsletterLoeschen,
  newsletterEmpfaengerSammeln, newsletterSendReservieren, newsletterSendAbschliessen,
  newsletterVersandStatus, newsletterAlsVersendetMarkieren,
  newsletterById, subscriberLoeschen,
} from "@/lib/db/newsletter";
import { sendEmailStrict } from "@/lib/email";
import { renderNewsletter } from "@/lib/newsletter/render";
import { getSiteUrl } from "@/lib/site-url";
import type { NewsletterBlock } from "@/types/newsletter";
import { z } from "zod";

async function adminCheck() {
  const session = await auth();
  if (!session || (session.user.role !== "admin" && session.user.role !== "superadmin")) {
    throw new Error("Нет прав");
  }
  return session.user.id;
}

export async function newsletterCreateAction(
  _prev: { ok?: boolean; fehler?: string } | null,
  formData: FormData
): Promise<{ ok?: boolean; fehler?: string }> {
  const adminId = await adminCheck();
  const titel   = String(formData.get("titel") ?? "").trim();
  const betreff = String(formData.get("betreff") ?? titel).trim();
  if (titel.length < 2) return { fehler: "Укажите название" };

  const n = await newsletterErstellen({ titel, betreff, erstellt_von: adminId });
  const base = await getModuleBase();
  redirect(`${base}/newsletter/${n.id}/edit`);
}

export async function newsletterUpdateAction(id: string, data: {
  titel?:     string;
  betreff?:   string;
  preheader?: string;
  blocks?:    NewsletterBlock[];
  segment_id?: string | null;
}): Promise<{ ok?: boolean }> {
  await adminCheck();
  const parsed = z.object({
    titel:z.string().min(1).max(200).optional(),betreff:z.string().min(1).max(200).optional(),
    preheader:z.string().max(200).optional(),segment_id:z.string().uuid().nullable().optional(),
    blocks:z.array(z.custom<NewsletterBlock>(value=>!!value && typeof value==='object' && 'type' in value && typeof value.type==='string')).optional(),
  }).parse(data);
  await newsletterAktualisieren(id, parsed);
  revalidatePath(`/admin/newsletter/${id}/edit`);
  return { ok: true };
}

export async function newsletterDeleteAction(id: string): Promise<void> {
  await adminCheck();
  await newsletterLoeschen(id);
  revalidatePath("/admin/newsletter");
}

/** Test-Versand an eine E-Mail-Adresse */
export async function newsletterTestAction(id: string, email: string): Promise<{ ok?: boolean; fehler?: string }> {
  await adminCheck();
  const n = await newsletterById(id);
  if (!n) return { fehler: "Рассылка не найдена" };

  const baseUrl = getSiteUrl();
  const html = renderNewsletter(n.blocks ?? [], {
    unsubscribe_url: `${baseUrl}/api/newsletter/unsubscribe?token=test`,
    basis_url:       baseUrl,
  });

  try {
    await sendEmailStrict({
      to:          [{ email, name: "Test" }],
      subject:     `[TEST] ${n.betreff}`,
      htmlContent: html,
      tags:        ["newsletter-test"],
    });
    return { ok: true };
  } catch (err) {
    return { fehler: err instanceof Error ? err.message : "Ошибка" };
  }
}

/** Vollversand an alle Subscriber (optional gefiltert) */
export async function newsletterVersendenAction(id: string): Promise<{ ok?: boolean; anzahl?: number; fehler?: string }> {
  await adminCheck();
  const n = await newsletterById(id);
  if (!n) return { fehler: "Рассылка не найдена" };
  if (n.status === "versendet") return { fehler: "Уже отправлено" };

  const empfaenger = await newsletterEmpfaengerSammeln(n.segment_id ?? undefined);
  if (empfaenger.length === 0) return { fehler: "Нет получателей" };

  const baseUrl = getSiteUrl();

  // Pro Empfänger: rendern (mit individuellem Unsubscribe-Link) + senden + buchen
  for (const e of empfaenger) {
    const html = renderNewsletter(n.blocks ?? [], {
      unsubscribe_url: `${baseUrl}/api/newsletter/unsubscribe?token=${e.unsubscribe_token}`,
      vorname:         e.vorname ?? undefined,
      basis_url:       baseUrl,
    });
    if (!(await newsletterSendReservieren({newsletter_id:id,email:e.email,
      subscriber_id:e.subscriber_id??undefined,customer_id:e.customer_id??undefined}))) continue;
    try {
      await sendEmailStrict({
        to:          [{ email: e.email, name: e.vorname ?? "" }],
        subject:     n.betreff,
        htmlContent: html,
        tags:        ["newsletter", `nl-${id.slice(0, 8)}`],
      });
    } catch (err) {
      console.error("[Newsletter Send]", e.email, err);
      await newsletterSendAbschliessen(id,e.email,false);
      continue;
    }
    // If this write fails after provider acceptance, retain the pending claim:
    // operator reconciliation is safer than automatically sending a duplicate.
    await newsletterSendAbschliessen(id,e.email,true);
  }

  const status = await newsletterVersandStatus(id);
  if (status.pending || status.failed) {
    revalidatePath("/admin/newsletter");
    return {fehler: status.pending
      ? "Отправка ещё выполняется или требует проверки после прерывания. Повторная отправка заблокирована."
      : "Часть писем не отправлена. Проверьте ошибку провайдера перед повторной попыткой.",anzahl:status.sent};
  }
  await newsletterAlsVersendetMarkieren(id, status.sent);
  revalidatePath("/admin/newsletter");
  return { ok: true, anzahl: status.sent };
}

// Subscriber-Aktionen
export async function subscriberDeleteAction(id: string): Promise<void> {
  await adminCheck();
  await subscriberLoeschen(id);
  revalidatePath("/admin/newsletter/subscribers");
}
