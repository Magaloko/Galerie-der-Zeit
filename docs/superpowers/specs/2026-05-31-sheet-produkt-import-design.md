# Sheet → Shop Produkt-Import — Design-Spec

> Erstellt 2026-05-31 (Brainstorming). Status: **freigegeben, Plan ausstehend**.
> Quelle: Google-Sheet (Inventar-Tracking) `10i4PtS40wzvs8aCck3yQsKxup0TEv0bbHgAaTGYa6AM`.

## 1. Ziel

Den manuell gepflegten Warenbestand aus dem Inventar-Sheet (~85 Artikel) als **Produkte in den Shop**
(`sebo.produkte`, Prod-DB) übernehmen — als **versteckte Entwürfe** (`aktiv=false`), damit nichts ohne
Foto öffentlich erscheint. Einmaliger, geprüfter Import (kein wiederkehrendes Feature).

## 2. Scope

- **Alle Produkt-Zeilen** des Sheets, inkl. „Verkauft" (Status `Verkauft` → `verkauft=true`; sonst
  `verkauft=false`).
- **Ausgeschlossen:** `Service`/Kosten-Zeilen (z.B. Почта, Перевод денег, Чемодан, Гравировщик машинка,
  Отправка/Отправка кольца, „Доп вилки … расходник") und leere Trailing-Zeilen. Diese sind keine
  Produkte, sondern Ausgaben/Dienste.
- **Bilder:** keine im Sheet → kein Import; Fotos werden später je Artikel im Admin ergänzt.

## 3. Feld-Mapping (`sebo.produkte`)

| Spalte | Quelle / Regel |
|---|---|
| `name` (NOT NULL) | „Товар" (RU, wie im Sheet) |
| `slug` (NOT NULL) | `uniqueSlug(name)` (bestehende Util; Kollisions-Suffix) |
| `preis` (NOT NULL) | **Wish Price (₸)**; fehlt → **Fact Sold (₸)**; fehlt beides → **FLAG, kein Insert** bis bepreist |
| `waehrung` | `'KZT'` (Sheet-Preise sind in ₸) |
| `kategorie_id` | Mapping §4 |
| `era` | „Год" als String (z.B. „1950"); leer/„–" → `null` |
| `verkauft` | `Status === "Verkauft"` |
| `aktiv` | **`false`** (versteckter Entwurf, gilt für alle) |
| `lagerbestand` | `1` (Default); Lot-Artikel (z.B. „10 клипсов (8 Units)") → **FLAG** zur manuellen Stückzahl |
| `meta.einkauf` | `{ wert: <zahl>, waehrung: "EUR"\|"KZT" }` aus „Закуп" (je Zeile €- oder ₸-Wert geparst). **Nicht** in Spalte `einkaufspreis` (vermeidet €/₸-Margen-Bug) |
| `meta.import` | `"sheet-2026-05-31"` (Marker → Insert vollständig reversibel) |
| Rest | DB-Defaults (`zustand='gut'`, `name_i18n='{}'`, …) |

## 4. Kategorie-Mapping

Aktive Shop-Kategorien: Часы(11) · Ювелирные изделия(10) · Посуда(12) · Столовые приборы(9) ·
Посеребренные сервировочные аксессуары(13) · Декор(2).

- `Uhren` → **Часы (11)**
- `Schmuck & Accessoires` → **Ювелирные изделия (10)** (NICHT die inaktive Kat 6)
- `Tableware` → Untertyp aus Name:
  - Приборы/Besteck (вилки, ложки, „приборы", Christofle/Zilmetta/золотые приборы) → **Столовые приборы (9)**
  - Посеребренt / Serviertabletts (подносы, „посеребренная чаша", Мороженицы mit Поднос) → **Посеребренные (13)**
  - sonst (Teller, Sets, Tassen, Porzellan, Hermes-Teller, Чайный набор) → **Посуда (12)**
- `Dienste` → **ausgeschlossen** (siehe §2)
- **Zeilen ohne Kategorie (~30):** aus dem Namen ableiten — клипсы/серьги/кольцо/бусы/ожерелье/
  цепь/подвеска → Schmuck(10); часы → Uhren(11); подсвечник/ракушка/маслёнка/чаша/поднос/хлебница/
  бокалы/sacharnisa/чайник/etagère → Posuda(12) bzw. Посеребренные(13) bei Silber/Serviert. Jede
  Ableitung wird in der Review-Tabelle als **Vermutung** markiert.

## 5. Daten-Bereinigung (in der Review-Tabelle gelöst)

- **Preis-Ranges** („70-75000", „29000/штука", „55000тг") → einen konkreten ₸-Wert wählen bzw. parsen; im
  Zweifel FLAG.
- **Formelfehler** im Sheet (`#REF!`, `#ERROR!`, `#N/A`) → ignorieren; betroffenen Preis FLAG.
- **Закуп-Währung** je Zeile erkennen (€ vs. „… тг"/„… тенге").
- **Doppelte Namen** („Часы Tissot" 2×, „Чайный набор Rosenthal" 2×) → `uniqueSlug` trennt; Namen ggf.
  präzisieren (in Review).

## 6. Ablauf (Prozess)

1. **Review-Tabelle erzeugen** — vollständige, gemappte & bereinigte Liste ALLER Zeilen (name · kategorie
   [+Vermutung-Flag] · preis ₸ · einkauf · era · verkauft · ausgeschlossen? · Flags). Als Markdown/CSV im
   Repo (`docs/…/import-review.md`).
2. **Nutzer-Review** — Mo prüft/korrigiert (v.a. Kategorie-Vermutungen, Preis-Flags, Ausschlüsse).
3. **Batched INSERT** via `mcp__supabase` (schreibfähig) — alle mit `aktiv=false` + `meta.import`-Marker;
   Slugs vorab generiert; in Transaktion/Batches.
4. **Verifikation** — Count importierter Rows; Stichprobe in `/app/produkte` (sichtbar, Entwurf);
   **nicht** im öffentlichen Shop/Katalog (aktiv=false). Kategorie-Verteilung plausibel.

## 7. Safety / Reversibilität

- Alles `aktiv=false` → kein Leak in den Public-Shop vor manueller Foto-/Freigabe.
- `meta.import="sheet-2026-05-31"` → vollständig reversibel:
  `DELETE FROM sebo.produkte WHERE meta->>'import'='sheet-2026-05-31'`.
- Prod-DB-Write erst nach Review-OK; INSERT-Statements werden vor Ausführung gezeigt.

## 8. Nicht-Ziele

- Keine Bilder, keine öffentliche Sichtbarkeit, keine €→₸-Kosten-Umrechnung (Original in `meta.einkauf`),
  kein wiederverwendbares Import-Feature, keine Änderung der bestehenden 5 Shop-Produkte.

## 9. Offene Detail-Punkte für die Plan-/Review-Phase

- Per-Item-Kategorie der ~30 unkategorisierten Zeilen (in Review-Tabelle bestätigen).
- Lot-Stückzahlen (z.B. „10 клипсов / 8 Units") — `lagerbestand` manuell.
- Artikel ohne jeden Preis (Wish + Fact leer) — bepreisen oder vom Import ausnehmen.
- Sheet erneut frisch ziehen kurz vor Import (Stand kann sich geändert haben).
