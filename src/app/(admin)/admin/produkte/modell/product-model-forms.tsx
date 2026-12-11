"use client";

import { useActionState } from "react";
import {
  collectionErstellenAction,
  productOptionErstellenAction,
  productVariantErstellenAction,
  type ProductModelActionState,
} from "./actions";

interface ProductChoice {
  id: string;
  name: string;
  slug: string;
  artikel_code: string | null;
  preis: number;
  waehrung: string | null;
}

const initial: ProductModelActionState = {};

export function ProductModelForms({ produkte }: { produkte: ProductChoice[] }) {
  const [collectionState, collectionAction, collectionPending] = useActionState(collectionErstellenAction, initial);
  const [optionState, optionAction, optionPending] = useActionState(productOptionErstellenAction, initial);
  const [variantState, variantAction, variantPending] = useActionState(productVariantErstellenAction, initial);

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <form action={collectionAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Collection</h3>
        <input name="title" required placeholder="Chronographen" className="field-input" />
        <input name="handle" required placeholder="chronographs" className="field-input" />
        <textarea name="beschreibung" placeholder="Beschreibung" className="field-input min-h-20" />
        <FormMessage state={collectionState} />
        <button className="btn-coral btn-coral-sm" disabled={collectionPending}>{collectionPending ? "..." : "Collection erstellen"}</button>
      </form>

      <form action={optionAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Product Option</h3>
        <ProductSelect produkte={produkte} />
        <div className="grid grid-cols-2 gap-2">
          <input name="title" required placeholder="Material" className="field-input" />
          <input name="handle" required placeholder="material" className="field-input" />
        </div>
        <textarea name="values" required placeholder="Steel, Gold, Leather" className="field-input min-h-20" />
        <FormMessage state={optionState} />
        <button className="btn-coral btn-coral-sm" disabled={optionPending}>{optionPending ? "..." : "Option erstellen"}</button>
      </form>

      <form action={variantAction} className="bg-vintage-white border border-vintage-sand p-4 space-y-3">
        <h3 className="font-serif text-lg text-vintage-espresso">Variant</h3>
        <ProductSelect produkte={produkte} />
        <input name="title" required placeholder="Steel / 38mm" className="field-input" />
        <input name="sku" placeholder="SKU optional" className="field-input" />
        <div className="grid grid-cols-3 gap-2">
          <input name="preis" type="number" min="0" step="0.01" placeholder="Preis" className="field-input" />
          <select name="waehrung" defaultValue="" className="field-input">
            <option value="">Basis</option><option value="KZT">KZT</option><option value="EUR">EUR</option><option value="USD">USD</option><option value="RUB">RUB</option>
          </select>
          <input name="inventory_quantity" type="number" min="0" defaultValue="0" className="field-input" />
        </div>
        <textarea name="option_values" placeholder="material: Steel, size: 38mm" className="field-input min-h-20" />
        <FormMessage state={variantState} />
        <button className="btn-coral btn-coral-sm" disabled={variantPending}>{variantPending ? "..." : "Variant erstellen"}</button>
      </form>
    </div>
  );
}

function ProductSelect({ produkte }: { produkte: ProductChoice[] }) {
  return (
    <select name="produkt_id" required className="field-input" defaultValue="">
      <option value="" disabled>Produkt wählen</option>
      {produkte.map(p => (
        <option key={p.id} value={p.id}>{p.name} · {p.artikel_code ?? p.slug}</option>
      ))}
    </select>
  );
}

function FormMessage({ state }: { state: ProductModelActionState }) {
  if (state.ok) return <p className="text-xs text-vintage-sage">Gespeichert.</p>;
  if (state.fehler) return <p className="text-xs text-vintage-burgundy">{state.fehler}</p>;
  return null;
}
