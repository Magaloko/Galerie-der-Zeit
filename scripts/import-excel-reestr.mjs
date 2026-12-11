/**
 * Idempotenter Import der Excel-Reestr-Daten (38 Verkaufs-/Reestr-Positionen
 * + 6 Lagerpositionen) in sebo.produkte + sebo.kategorien + EUR-Wechselkurs.
 *
 * Verwendung:
 *   node scripts/import-excel-reestr.mjs            # Dry-Run (nur lesen, nichts schreiben)
 *   node scripts/import-excel-reestr.mjs --apply    # Führt idempotenten Import aus
 *
 * Sicherheit:
 *   - Jede Zeile bekommt ein eindeutiges `meta.excel_import_key` (z.B. "reestr-01", "sklad-01").
 *   - Bereits importierte Zeilen werden erkannt und übersprungen (kein Duplikat).
 *   - Bestehende Kategorien werden per Name gematcht; fehlende Kategorien angelegt.
 *   - Läuft in einer Transaktion (alles oder nichts).
 */

import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

function slugify(input) {
  const map = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
    и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
    с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
    ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  };
  return String(input)
    .toLowerCase()
    .split("")
    .map((ch) => (map[ch] !== undefined ? map[ch] : ch))
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "item";
}

const EUR_TO_KZT = 502.74;

/** 38 Positionen aus «ПОЛНЫЙ РЕЕСТР ПРОДАННЫХ ТОВАРОВ» */
const REESTR_ITEMS = [
  { key: "reestr-01", ru: "Ваза ручной росписи", en: "Hand-painted vase", cat: "Декор и текстиль", ek: 20, preis: 37000, curr: "KZT", sold: true },
  { key: "reestr-02", ru: "Поднос", en: "Tray", cat: "Сервировка и серебро", ek: 15, preis: 32000, curr: "KZT", sold: true },
  { key: "reestr-03", ru: "Будильник", en: "Alarm clock", cat: "Декор и текстиль", ek: 20, preis: 25000, curr: "KZT", sold: true },
  { key: "reestr-04", ru: "Скатерть и салфетки", en: "Tablecloth & napkins", cat: "Декор и текстиль", ek: 35, preis: 69000, curr: "KZT", sold: true },
  { key: "reestr-05", ru: "Костеры", en: "Coasters", cat: "Сервировка и серебро", ek: 15, preis: 35000, curr: "KZT", sold: true },
  { key: "reestr-06", ru: "Сахарница №1", en: "Sugar bowl #1", cat: "Сервировка и серебро", ek: 32, preis: 120, curr: "EUR", sold: true },
  { key: "reestr-07", ru: "Менажница", en: "Divided serving dish", cat: "Сервировка и серебро", ek: 40, preis: 115, curr: "EUR", sold: true },
  { key: "reestr-08", ru: "Поднос шеффилд", en: "Sheffield tray", cat: "Сервировка и серебро", ek: 40, preis: 110, curr: "EUR", sold: true },
  { key: "reestr-09", ru: "Щипцы серебряные №1", en: "Silver tongs #1", cat: "Сервировка и серебро", ek: 4, preis: 19000, curr: "KZT", sold: true },
  { key: "reestr-10", ru: "Щипцы серебряные №2", en: "Silver tongs #2", cat: "Сервировка и серебро", ek: 20, preis: 27000, curr: "KZT", sold: true },
  { key: "reestr-11", ru: "Сахарница №2", en: "Sugar bowl #2", cat: "Сервировка и серебро", ek: 25, preis: 28000, curr: "KZT", sold: true },
  { key: "reestr-12", ru: "Браслет", en: "Bracelet", cat: "Украшения", ek: 180, preis: 174000, curr: "KZT", sold: true },
  { key: "reestr-13", ru: "Кольцо №1", en: "Ring #1", cat: "Украшения", ek: 148, preis: 130000, curr: "KZT", sold: true },
  { key: "reestr-14", ru: "Кольцо №2", en: "Ring #2", cat: "Украшения", ek: 70, preis: 86000, curr: "KZT", sold: true },
  { key: "reestr-15", ru: "Кольцо №3", en: "Ring #3", cat: "Украшения", ek: 83, preis: 92000, curr: "KZT", sold: true },
  { key: "reestr-16", ru: "Бокалы", en: "Glasses", cat: "Стекло и бар", ek: 45, preis: 106000, curr: "KZT", sold: true },
  { key: "reestr-17", ru: "Рамки для фото", en: "Photo frames", cat: "Декор и текстиль", ek: 40, preis: 110, curr: "EUR", sold: true },
  { key: "reestr-18", ru: "Бокалы виллерой", en: "Villeroy glasses", cat: "Стекло и бар", ek: 110, preis: 225, curr: "EUR", sold: true },
  { key: "reestr-19", ru: "Подставка под шампанское", en: "Champagne stand", cat: "Стекло и бар", ek: 75, preis: 107000, curr: "KZT", sold: true },
  { key: "reestr-20", ru: "Набор кофейный серебряный", en: "Silver coffee set", cat: "Сервировка и серебро", ek: 122, preis: 129000, curr: "KZT", sold: true },
  { key: "reestr-21", ru: "Подставка из латуни", en: "Brass stand", cat: "Декор и текстиль", ek: 15, preis: 18000, curr: "KZT", sold: true },
  { key: "reestr-22", ru: "Крючок для коддлера", en: "Egg coddler hook", cat: "Сервировка и серебро", ek: 65, preis: 120, curr: "EUR", sold: true },
  { key: "reestr-23", ru: "Щипцы для сахара", en: "Sugar tongs", cat: "Сервировка и серебро", ek: 10.5, preis: 11000, curr: "KZT", sold: true },
  { key: "reestr-24", ru: "Сахарница Вотерфорд", en: "Waterford sugar bowl", cat: "Стекло и бар", ek: 5, preis: 30000, curr: "KZT", sold: true },
  { key: "reestr-25", ru: "Лопатка нож с золотым верхом и серебряной ручкой", en: "Gilt-blade cake server with silver handle", cat: "Сервировка и серебро", ek: 25, preis: 26000, curr: "KZT", sold: true },
  { key: "reestr-26", ru: "Сахарница с молочницей и подносом", en: "Sugar bowl, creamer & tray set", cat: "Сервировка и серебро", ek: 17, preis: 40, curr: "EUR", sold: true },
  { key: "reestr-27", ru: "Совок из меди", en: "Copper scoop", cat: "Сервировка и серебро", ek: 28, preis: 28000, curr: "KZT", sold: true },
  { key: "reestr-28", ru: "Рамки серебряные для фото", en: "Silver photo frames", cat: "Декор и текстиль", ek: 45, preis: 85000, curr: "KZT", sold: true },
  { key: "reestr-29", ru: "Серьги с гранатами", en: "Garnet earrings", cat: "Украшения", ek: 130, preis: 115000, curr: "KZT", sold: true },
  { key: "reestr-30", ru: "Статуя", en: "Statue", cat: "Декор и текстиль", ek: 0, preis: 100, curr: "EUR", sold: true },
  { key: "reestr-31", ru: "Ведро для шампанское", en: "Champagne bucket", cat: "Сервировка и серебро", ek: 30, preis: 87000, curr: "KZT", sold: true },
  { key: "reestr-32", ru: "Coffee Set mit Serviertablet", en: "Coffee Set mit Serviertablet", cat: "Сервировка и серебро", ek: 42, preis: 88000, curr: "KZT", sold: false },
  { key: "reestr-33", ru: "Shkatulka Yabloko", en: "Shkatulka Yabloko", cat: "Декор и текстиль", ek: 5, preis: 19000, curr: "KZT", sold: true },
  { key: "reestr-34", ru: "Silber Teller WMF", en: "Silber Teller WMF", cat: "Сервировка и серебро", ek: 3, preis: 18000, curr: "KZT", sold: true },
  { key: "reestr-35", ru: "Kolye iz Granata 1896 y.", en: "Kolye iz Granata 1896 y.", cat: "Украшения", ek: 415, preis: 800, curr: "EUR", sold: true },
  { key: "reestr-36", ru: "Ведро шеффилд", en: "Sheffield bucket", cat: "Сервировка и серебро", ek: 58, preis: 100, curr: "EUR", sold: true },
  { key: "reestr-37", ru: "Итальянская разная ручная работа. фоторамка серебро", en: "Italian handmade silver photo frame", cat: "Декор и текстиль", ek: 20, preis: 120, curr: "EUR", sold: true },
  { key: "reestr-38", ru: "Бокалы (коллекционные)", en: "Glasses (collectible)", cat: "Стекло и бар", ek: 950, preis: 1500, curr: "EUR", sold: false },
];

/** 6 Positionen aus «Складской учёт (товары в наличии)» */
const SKLAD_ITEMS = [
  { key: "sklad-01", ru: "Щипцы для сахара (склад)", en: "Sugar tongs", cat: "Сервировка и серебро", qty: 1, note: "Склад / Витрина" },
  { key: "sklad-02", ru: "Сахарница (склад)", en: "Sugar bowl", cat: "Сервировка и серебро", qty: 1, note: "Склад / Витрина" },
  { key: "sklad-03", ru: "Корзинка эта", en: "Basket", cat: "Декор и текстиль", qty: 1, note: "Склад / Витрина" },
  { key: "sklad-04", ru: "Корзина со стеклянной вставкой", en: "Basket with glass insert", cat: "Сервировка и серебро", qty: 1, note: "Склад / Витрина" },
  { key: "sklad-05", ru: "Поднос (склад)", en: "Tray", cat: "Сервировка и серебро", qty: 1, note: "Склад / Витрина" },
  { key: "sklad-06", ru: "Набор столовых приборов на 12 персон", en: "Cutlery set for 12 persons", cat: "Сервировка и серебро", qty: 2, note: "Склад / Витрина" },
];

async function main() {
  loadEnvLocal();
  const apply = process.argv.includes("--apply");
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL nicht gesetzt.");
    process.exit(1);
  }

  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const existingCats = await client.query(`SELECT id, name, slug FROM sebo.kategorien ORDER BY id`);
    const existingKeysRes = await client.query(
      `SELECT meta->>'excel_import_key' AS key FROM sebo.produkte WHERE meta ? 'excel_import_key'`,
    );
    const existingKeys = new Set(existingKeysRes.rows.map((r) => r.key));
    const totalProdRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM sebo.produkte`);

    console.log(`Modus: ${apply ? "APPLY (schreibt in DB)" : "DRY-RUN (nur lesen)"}`);
    console.log(`Bestehende Produkte in DB: ${totalProdRes.rows[0].cnt}`);
    console.log(`Bereits importierte Excel-Keys: ${existingKeys.size}`);
    console.log(`Bestehende Kategorien: ${existingCats.rows.map((c) => `${c.id}:${c.name}`).join(", ")}`);

    const allItems = [
      ...REESTR_ITEMS.map((item) => ({
        ...item,
        qty: item.sold ? 0 : 1,
        note: item.sold ? "Импорт Excel (продано)" : "Склад / Витрина",
      })),
      ...SKLAD_ITEMS.map((item) => ({
        ...item,
        ek: null,
        preis: 0,
        curr: "KZT",
        sold: false,
      })),
    ];

    const toInsert = allItems.filter((i) => !existingKeys.has(i.key));
    console.log(`Neu zu importieren: ${toInsert.length} von ${allItems.length} Positionen`);

    if (!apply) {
      console.log("Dry-Run beendet. Mit --apply ausführen, um den Import durchzuführen.");
      return;
    }

    await client.query("BEGIN");

    // 1. Kategorien sicherstellen
    const catByName = new Map(existingCats.rows.map((c) => [c.name.trim().toLowerCase(), c.id]));
    const neededCats = [...new Set(allItems.map((i) => i.cat).filter(Boolean))];
    for (const catName of neededCats) {
      if (!catByName.has(catName.toLowerCase())) {
        const slug = `${slugify(catName)}-${Date.now().toString(36).slice(-4)}`;
        const ins = await client.query(
          `INSERT INTO sebo.kategorien (name, slug, aktiv, sortierung) VALUES ($1, $2, true, 50) RETURNING id`,
          [catName, slug],
        );
        catByName.set(catName.toLowerCase(), ins.rows[0].id);
        console.log(`+ Kategorie angelegt: ${catName} (id=${ins.rows[0].id})`);
      }
    }

    // 2. EUR/KZT Kurs aktualisieren
    await client.query(
      `UPDATE sebo.wechselkurse SET rate_to_kzt = $1, quelle = 'excel_import', aktualisiert_am = now() WHERE waehrung = 'EUR'`,
      [EUR_TO_KZT],
    );

    // 3. Produkte idempotent einfügen (aktiv=false, b2c_mode='hidden', damit Shop-Vitrine sauber bleibt!)
    let inserted = 0;
    for (const item of toInsert) {
      const katId = item.cat ? (catByName.get(item.cat.toLowerCase()) ?? null) : null;
      const slug = `${slugify(item.ru)}-${item.key}`;
      const nameI18n = { ru: item.ru, ...(item.en ? { en: item.en } : {}) };
      const meta = {
        excel_import_key: item.key,
        reestr_note: item.note,
      };

      await client.query(
        `INSERT INTO sebo.produkte
           (name, slug, preis, einkaufspreis, waehrung, kategorie_id,
            zustand, lagerbestand, verkauft, aktiv, b2c_mode,
            name_i18n, meta, veroeffentlicht_am)
         VALUES
           ($1, $2, $3, $4, $5, $6,
            'sehr_gut', $7, $8, false, 'hidden',
            $9::jsonb, $10::jsonb, now())`,
        [
          item.ru,
          slug,
          item.preis,
          item.ek,
          item.curr,
          katId,
          item.qty,
          item.sold,
          JSON.stringify(nameI18n),
          JSON.stringify(meta),
        ],
      );
      inserted += 1;
    }

    await client.query("COMMIT");
    console.log(`✓ Import abgeschlossen: ${inserted} Positionen eingefügt, EUR/KZT=${EUR_TO_KZT}.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Import fehlgeschlagen:", err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
