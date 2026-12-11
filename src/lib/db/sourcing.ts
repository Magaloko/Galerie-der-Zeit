import { query } from "./index";
import { calculateSourcingMetrics } from "@/lib/sourcing";
import type { SourcingMetrics, SourcingPlatform, SourcingStatus } from "@/lib/sourcing";
import type { Waehrung } from "@/lib/db/wechselkurse";

export interface SourcingCandidateInput {
  source_platform: SourcingPlatform;
  source_url: string;
  titel: string;
  kategorie_id: number | null;
  asking_price: number;
  asking_currency: Waehrung;
  asking_rate_to_kzt: number;
  shipping_cost: number;
  shipping_currency: Waehrung;
  shipping_rate_to_kzt: number;
  estimated_sale_price: number;
  sale_currency: Waehrung;
  sale_rate_to_kzt: number;
  status: SourcingStatus;
  notizen: string | null;
  erstellt_von: string | null;
}

interface SourcingCandidateRow extends Omit<SourcingCandidateInput, "erstellt_von"> {
  id: string;
  kategorie_name: string | null;
  erstellt_von: string | null;
  erstellt_am: string;
  aktualisiert_am: string;
}

export type SourcingCandidate = SourcingCandidateRow & SourcingMetrics;

export async function sourcingCandidatesListe(limit = 100): Promise<SourcingCandidate[]> {
  const result = await query<SourcingCandidateRow>(
    `SELECT sc.id, sc.source_platform, sc.source_url, sc.titel,
            sc.kategorie_id, k.name AS kategorie_name,
            sc.asking_price::float, sc.asking_currency,
            sc.asking_rate_to_kzt::float,
            sc.shipping_cost::float, sc.shipping_currency,
            sc.shipping_rate_to_kzt::float,
            sc.estimated_sale_price::float, sc.sale_currency,
            sc.sale_rate_to_kzt::float,
            sc.status, sc.notizen, sc.erstellt_von,
            sc.erstellt_am, sc.aktualisiert_am
       FROM sebo.sourcing_candidates sc
       LEFT JOIN sebo.kategorien k ON k.id = sc.kategorie_id
      ORDER BY sc.erstellt_am DESC
      LIMIT $1`,
    [Math.max(1, Math.min(limit, 100))],
  );
  return result.rows.map(row => ({ ...row, ...calculateSourcingMetrics(row) }));
}

export async function sourcingCandidateAnlegen(input: SourcingCandidateInput): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO sebo.sourcing_candidates
       (source_platform, source_url, titel, kategorie_id,
        asking_price, asking_currency, asking_rate_to_kzt,
        shipping_cost, shipping_currency, shipping_rate_to_kzt,
        estimated_sale_price, sale_currency, sale_rate_to_kzt,
        status, notizen, erstellt_von)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     RETURNING id`,
    [
      input.source_platform, input.source_url, input.titel, input.kategorie_id,
      input.asking_price, input.asking_currency, input.asking_rate_to_kzt,
      input.shipping_cost, input.shipping_currency, input.shipping_rate_to_kzt,
      input.estimated_sale_price, input.sale_currency, input.sale_rate_to_kzt,
      input.status, input.notizen, input.erstellt_von,
    ],
  );
  return result.rows[0].id;
}

export async function sourcingStatusSetzen(id: string, status: SourcingStatus): Promise<void> {
  await query(
    `UPDATE sebo.sourcing_candidates SET status = $2 WHERE id = $1`,
    [id, status],
  );
}
