"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { alleWechselkurse, type Waehrung } from "@/lib/db/wechselkurse";
import { sourcingCandidateAnlegen, sourcingStatusSetzen } from "@/lib/db/sourcing";
import { parseSourcingForm, SOURCING_STATUSES } from "@/lib/sourcing";

export type SourcingActionState = { ok: boolean; fehler?: string };

function refreshSourcingPages() {
  revalidatePath("/app/preisanalyse");
  revalidatePath("/admin/preisanalyse");
}

export async function sourcingCandidateAnlegenAction(
  _previous: SourcingActionState,
  formData: FormData,
): Promise<SourcingActionState> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, fehler: "Нет прав" };

  const parsed = parseSourcingForm(formData);
  if (!parsed.success) {
    return { ok: false, fehler: parsed.error.issues[0]?.message ?? "Проверьте данные" };
  }

  try {
    const rates = await alleWechselkurse();
    const rateFor = (currency: Waehrung) => {
      const rate = rates.find(item => item.waehrung === currency)?.rate_to_kzt;
      if (!rate || rate <= 0) throw new Error(`missing exchange rate: ${currency}`);
      return rate;
    };
    const data = parsed.data;

    await sourcingCandidateAnlegen({
      source_platform: data.source_platform,
      source_url: data.source_url,
      titel: data.titel,
      kategorie_id: data.kategorie_id,
      asking_price: data.asking_price,
      asking_currency: data.asking_currency,
      asking_rate_to_kzt: rateFor(data.asking_currency),
      shipping_cost: data.shipping_cost,
      shipping_currency: data.shipping_currency,
      shipping_rate_to_kzt: rateFor(data.shipping_currency),
      estimated_sale_price: data.estimated_sale_price,
      sale_currency: data.sale_currency,
      sale_rate_to_kzt: rateFor(data.sale_currency),
      status: data.status,
      notizen: data.notizen || null,
      erstellt_von: session.user.id ?? null,
    });
    refreshSourcingPages();
    return { ok: true };
  } catch (error) {
    console.error("[sourcing] Candidate konnte nicht angelegt werden", error);
    return { ok: false, fehler: "Не удалось сохранить находку. Попробуйте ещё раз." };
  }
}

export async function sourcingStatusSetzenAction(id: string, formData: FormData): Promise<void> {
  const session = await requireAdminSession();
  if (!session) return;

  const parsed = SOURCING_STATUSES.find(status => status === formData.get("status"));
  if (!parsed) return;

  await sourcingStatusSetzen(id, parsed);
  refreshSourcingPages();
}
