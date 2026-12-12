"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { b2bAntragStellenAction } from "./actions";

export function B2bAntragsFormular({
  initial,
}: { initial: { company_name: string; ust_id: string; company_note: string } }) {
  const [state, formAction, isPending] = useActionState(b2bAntragStellenAction, null);

  return (
    <form action={formAction} className="space-y-4">
      {state?.ok && (
        <div className="flex items-center gap-2 p-3 bg-vintage-sage/10 border border-vintage-sage/30 text-vintage-forest text-sm font-sans" style={{ borderRadius: "var(--radius-vintage)" }}>
          <CheckCircle2 className="w-4 h-4" /> Application submitted. We will get back to you within 1–2 business days.
        </div>
      )}
      {state?.fehler && (
        <div className="flex items-center gap-2 p-3 bg-vintage-burgundy/10 border border-vintage-burgundy/30 text-vintage-burgundy text-sm font-sans" style={{ borderRadius: "var(--radius-vintage)" }}>
          <AlertCircle className="w-4 h-4" /> {state.fehler}
        </div>
      )}
      <Input label="Company Name" name="company_name" defaultValue={initial.company_name} required />
      <Input label="VAT / Tax ID" name="ust_id" defaultValue={initial.ust_id} placeholder="ATU12345678" hint="If you do not have a VAT ID, please add a note below" />
      <Textarea label="Notes (if no VAT ID)" name="company_note" defaultValue={initial.company_note} rows={3} placeholder="e.g. Interior design studio, sole proprietor, registration number..." />
      <Button type="submit" loading={isPending}>Submit Application</Button>
    </form>
  );
}
