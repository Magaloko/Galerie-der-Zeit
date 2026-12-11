/**
 * Einmalige, idempotente Backfill-Migration für Dual-Write `meta.einkauf` + `einkaufspreis`:
 *
 * Für jede Produktzeile ohne `meta.einkauf`, bei der `einkaufspreis` gesetzt ist und
 * offensichtlich in EUR vorliegt (entweder via `meta.excel_import_key` aus dem CSV-Import
 * ODER `waehrung = 'KZT'` und `einkaufspreis > 0 AND einkaufspreis < preis / 50`):
 *   1. Schreibt `meta.einkauf = { wert: old_ek_eur, waehrung: "EUR", kurs: eurKurs }`
 *   2. Rechnet `einkaufspreis` bei `waehrung = 'KZT'` in KZT um (bei `waehrung = 'EUR'` unverändert).
 *
 * Danach arbeiten Склад и финансы (`reestr.ts`), Статистика (`statistiken.ts`) und
 * Product Readiness (`product-readiness.ts`) konsistent auf denselben Daten.
 *
 * Verwendung:
 *   node scripts/backfill-meta-einkauf.mjs           # Dry-Run (nur lesen)
 *   node scripts/backfill-meta-einkauf.mjs --apply   # Ausführen (in Transaktion)
 */

import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

async function main() {
  loadEnvLocal();
  const apply = process.argv.includes("--apply");
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const kursRes = await client.query(`SELECT rate_to_kzt::float AS rate FROM sebo.wechselkurse WHERE waehrung = 'EUR' LIMIT 1`);
    const eurKurs = kursRes.rows[0]?.rate ?? 502.74;

    const candidatesRes = await client.query(`
      SELECT id, name, waehrung, preis::float AS preis, einkaufspreis::float AS ek,
             (meta ? 'excel_import_key') AS is_excel
        FROM sebo.produkte
       WHERE einkaufspreis IS NOT NULL
         AND NOT (COALESCE(meta, '{}'::jsonb) ? 'einkauf')
         AND (
           (COALESCE(meta, '{}'::jsonb) ? 'excel_import_key')
           OR (waehrung = 'KZT' AND einkaufspreis > 0 AND preis > 0 AND einkaufspreis < preis / 50)
           OR (waehrung = 'EUR')
         )
       ORDER BY erstellt_am DESC
    `);

    const rows = candidatesRes.rows;
    console.log(`Modus: ${apply ? "APPLY" : "DRY-RUN"} | EUR/KZT=${eurKurs} | Kandidaten: ${rows.length}`);
    for (const r of rows.slice(0, 8)) {
      const targetEk = r.waehrung === "KZT" ? Math.round(r.ek * eurKurs * 100) / 100 : r.ek;
      console.log(`  - ${r.name} (${r.waehrung}, preis=${r.preis}): EK ${r.ek} € → spalte=${targetEk} ${r.waehrung}, meta.einkauf.wert=${r.ek}`);
    }
    if (rows.length > 8) console.log(`  … und ${rows.length - 8} weitere.`);

    if (!apply) {
      console.log("Dry-Run beendet. Mit --apply ausführen.");
      return;
    }

    await client.query("BEGIN");
    let updated = 0;
    for (const r of rows) {
      const targetEk = r.waehrung === "KZT" ? Math.round(r.ek * eurKurs * 100) / 100 : r.ek;
      const metaEinkauf = { wert: r.ek, waehrung: "EUR", kurs: eurKurs };
      await client.query(
        `UPDATE sebo.produkte
            SET einkaufspreis = $1,
                meta = jsonb_set(COALESCE(meta, '{}'::jsonb), '{einkauf}', $2::jsonb, true)
          WHERE id = $3`,
        [targetEk, JSON.stringify(metaEinkauf), r.id],
      );
      updated += 1;
    }
    await client.query("COMMIT");
    console.log(`✓ Backfill abgeschlossen: ${updated} Produkte aktualisiert.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Backfill fehlgeschlagen:", err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
