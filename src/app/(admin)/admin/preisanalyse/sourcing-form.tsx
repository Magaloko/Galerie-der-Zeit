"use client";

import { useActionState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, Plus } from "lucide-react";
import {
  sourcingCandidateAnlegenAction,
  type SourcingActionState,
} from "./actions";

interface CategoryOption {
  id: number;
  name: string;
}

const CURRENCIES = ["KZT", "EUR", "USD", "RUB"].map(value => ({ value, label: value }));
const PLATFORMS = [
  { value: "auto", label: "Определить по ссылке" },
  { value: "vinted", label: "Vinted" },
  { value: "willhaben", label: "Willhaben" },
  { value: "instagram", label: "Instagram" },
  { value: "flohmarkt", label: "Блошиный рынок" },
  { value: "haendler", label: "Дилер" },
  { value: "privat", label: "Частное лицо" },
  { value: "sonst", label: "Другое" },
];

const INITIAL: SourcingActionState = { ok: false };

export function SourcingForm({ categories }: { categories: CategoryOption[] }) {
  const [state, formAction, pending] = useActionState(sourcingCandidateAnlegenAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <div aria-live="polite">
        {state.fehler && (
          <div className="settings-danger flex items-center gap-2 p-3 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" /> {state.fehler}
          </div>
        )}
        {state.ok && (
          <div className="settings-note flex items-center gap-2 p-3 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> Находка сохранена.
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Input id="sourcing-url" label="Ссылка на находку" name="source_url" type="url" tone="app" required maxLength={1000} placeholder="https://www.vinted.at/items/…" className="min-h-11" />
        <Select id="sourcing-platform" label="Источник" name="source_platform" tone="app" options={PLATFORMS} defaultValue="auto" className="min-h-11" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Input id="sourcing-title" label="Название" name="titel" tone="app" required maxLength={200} placeholder="Villeroy & Boch · сервиз" className="min-h-11" />
        <Select
          id="sourcing-category"
          label="Категория"
          name="kategorie_id"
          tone="app"
          placeholder="Не выбрана"
          options={categories.map(category => ({ value: category.id, label: category.name }))}
          className="min-h-11"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MoneyField label="Цена покупки" amountName="asking_price" currencyName="asking_currency" required defaultCurrency="EUR" />
        <MoneyField label="Доставка" amountName="shipping_cost" currencyName="shipping_currency" defaultCurrency="EUR" />
        <MoneyField label="Целевая цена" amountName="estimated_sale_price" currencyName="sale_currency" required defaultCurrency="KZT" />
      </div>

      <Textarea id="sourcing-notes" label="Заметки по состоянию и продавцу" name="notizen" tone="app" rows={3} maxLength={2000} className="min-h-24" />
      <input type="hidden" name="status" value="candidate" />

      <div className="flex justify-end">
        <Button variant="step" type="submit" loading={pending} icon={<Plus className="w-4 h-4" />}>
          Сохранить находку
        </Button>
      </div>
    </form>
  );
}
function MoneyField({
  label, amountName, currencyName, required, defaultCurrency,
}: {
  label: string;
  amountName: string;
  currencyName: string;
  required?: boolean;
  defaultCurrency: string;
}) {
  return (
    <fieldset className="grid grid-cols-[minmax(0,1fr)_88px] gap-2">
      <legend className="sr-only">{label}</legend>
      <Input id={`${amountName}-amount`} label={label} name={amountName} type="number" min="0" step="0.01" tone="app" required={required} placeholder="0" className="min-h-11" />
      <Select id={`${amountName}-currency`} label="Валюта" name={currencyName} tone="app" options={CURRENCIES} defaultValue={defaultCurrency} className="min-h-11" />
    </fieldset>
  );
}
