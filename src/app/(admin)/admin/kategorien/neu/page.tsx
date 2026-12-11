import { getModuleBase } from "@/lib/module-base-server";
import { BackLink } from "@/components/ui/back-link";
import { alleKategorienAdmin } from "@/lib/db/kategorien";
import { KategorieFormular } from "@/components/kategorien/kategorie-formular";
import { kategorieErstellenAction } from "../actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Новая категория" };

export default async function NeueKategoriePage() {
  const base = await getModuleBase();
  const elternKandidaten = await alleKategorienAdmin();

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/kategorien`}>Категории</BackLink>
        <span>/</span>
        <span className="text-vintage-ink">Новая</span>
      </div>

      <div>
        <p className="text-vintage-gold text-xs tracking-widest">✦</p>
        <h1 className="font-serif text-2xl text-vintage-espresso">Новая категория</h1>
      </div>

      <KategorieFormular
        elternKandidaten={elternKandidaten}
        action={kategorieErstellenAction}
      />
    </div>
  );
}
