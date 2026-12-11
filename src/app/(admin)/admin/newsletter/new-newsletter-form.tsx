"use client";

import { useActionState } from "react";
import { Plus, ArrowRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { newsletterCreateAction } from "./actions";

export function NewNewsletterForm() {
  const [, formAction, isPending] = useActionState(newsletterCreateAction, null);

  return (
    <details className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
      <summary className="font-serif text-vintage-espresso cursor-pointer flex items-center gap-2">
        <Plus className="w-4 h-4 text-vintage-gold" /> Новая рассылка
      </summary>
      <form action={formAction} className="mt-5 space-y-4">
        <Input label="Внутреннее название" name="titel" required placeholder="Летняя рассылка 2026" />
        <Input label="Тема письма" name="betreff" required placeholder="Новые винтажные находки ✦" />
        <Button type="submit" variant="step" loading={isPending} iconRight={<ArrowRight className="w-4 h-4" />}>Создать и открыть</Button>
      </form>
    </details>
  );
}
