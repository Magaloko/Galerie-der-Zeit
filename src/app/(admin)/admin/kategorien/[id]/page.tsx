import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { alleKategorienAdmin, kategorieById } from "@/lib/db/kategorien";
import { attributeDerKategorie } from "@/lib/db/kategorie-attribute";
import { KategorieFormular } from "@/components/kategorien/kategorie-formular";
import { AttributeEditor } from "@/components/kategorien/attribute-editor";
import { kategorieAktualisierenAction, kategorieLoeschenAction } from "../actions";
import type { Metadata } from "next";

interface Props { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const k = await kategorieById(Number(id));
  return { title: k ? `Изменить: ${k.name}` : "Категория не найдена" };
}

export default async function KategorieEditPage({ params }: Props) {
  const base = await getModuleBase();
  const { id } = await params;
  const katId = Number(id);
  const [kat, alle, attribute] = await Promise.all([
    kategorieById(katId),
    alleKategorienAdmin(),
    attributeDerKategorie(katId).catch(() => []),
  ]);
  if (!kat) notFound();

  const updateAction = kategorieAktualisierenAction.bind(null, katId);
  const deleteAction = kategorieLoeschenAction.bind(null, katId);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/kategorien`}>Категории</BackLink>
        <span>/</span>
        <span className="text-vintage-ink truncate max-w-48">{kat.name}</span>
      </div>

      <div>
        <p className="text-vintage-gold text-xs tracking-widest">✦</p>
        <h1 className="font-serif text-2xl text-vintage-espresso">{kat.name}</h1>
        <p className="text-vintage-dust text-xs font-sans mt-0.5">
          ID: {kat.id} · Slug: {kat.slug}
          {kat.anzahl !== undefined && ` · товаров: ${kat.anzahl}`}
        </p>
      </div>

      <KategorieFormular
        kategorie={{ ...kat, anzahl: kat.anzahl ?? 0 }}
        elternKandidaten={alle}
        action={updateAction}
        loeschenAction={deleteAction}
      />

      <div className="pt-2 border-t" style={{ borderColor: "var(--color-line)" }}>
        <AttributeEditor kategorieId={katId} initial={attribute} />
      </div>
    </div>
  );
}
