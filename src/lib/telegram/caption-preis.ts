/**
 * Preis-Parser für Telegram-Foto-Captions (Produkt-Schnellanlage).
 *
 * Eigenes Mini-Modul ohne schwere Imports (kein sharp / DB), damit es pur
 * unit-testbar bleibt. Wird von produkt-erstellung.ts verwendet.
 *
 * Liest aus einer Caption-Zeile einen KZT-Preis (ganzzahlig, keine Nachkomma).
 * Akzeptiert u.a.:
 *   "45000" · "45 000" · "45.000" · "45000₸" · "45 000 тг" · "45000 тенге"
 *   "Цена: 45000" · "цена 45 000 ₸" · "стоимость — 45000"
 * Gibt null zurück, wenn die Zeile kein plausibler Preis ist (>1, < 100 Mrd) —
 * so wird z.B. eine Epoche-Zeile wie "1970-е" NICHT als Preis missverstanden.
 */
const WAEHRUNG_RE = /(?:₸|тг\.?|тенге|tenge|kzt)/i;
const MARKER_RE   = /(?:цена|стоимость|price|preis)/i;

/**
 * True, wenn die Zeile den Preis EXPLIZIT markiert — entweder per Währung
 * (₸ / тг / тенге / kzt) oder Schlüsselwort (Цена / стоимость / price / preis).
 * Eine NACKTE Zahl (z.B. eine Jahreszahl wie „1950") gilt NICHT als markiert.
 *
 * Wird genutzt, um die Auto-Veröffentlichung abzusichern: nur ein klar
 * markierter Preis schaltet ein Stück live; eine bloße Zahl bleibt Entwurf.
 */
export function preisHatMarker(zeile: string): boolean {
  const s = zeile.trim();
  return MARKER_RE.test(s) || WAEHRUNG_RE.test(s);
}

export function parsePreis(zeile: string): number | null {
  const s = zeile.trim();
  if (!s) return null;

  // (a) Mit explizitem Marker (Цена/стоимость/price/preis), oder
  const markerMatch = s.match(/(?:цена|стоимость|price|preis)\s*[:=–—-]?\s*([\d][\d\s.,'`]*)/i);
  // (b) reine Zahl-Zeile mit optionalem Währungssuffix.
  const pureMatch   = s.match(/^([\d][\d\s.,'`]*)\s*(?:₸|тг\.?|тенге|tenge|kzt|t)?\.?$/i);

  const roh = markerMatch?.[1] ?? pureMatch?.[1];
  if (!roh) return null;

  // KZT hat keine Nachkommastellen → alle Nicht-Ziffern (Tausender-Trenner) raus.
  const digits = roh.replace(/\D/g, "");
  if (!digits) return null;

  const n = parseInt(digits, 10);
  if (!Number.isFinite(n) || n <= 1 || n > 100_000_000_000) return null;
  return n;
}

export type CaptionCurrency = 'KZT' | 'EUR' | 'USD' | 'RUB';

/** Explicit currency is mandatory. Ambiguous separators are left for human review. */
export function parseCaptionPrice(line: string): { amount: number; currency: CaptionCurrency } | null {
  const currencies: Record<string, CaptionCurrency> = {
    '₸': 'KZT', 'тг': 'KZT', 'тг.': 'KZT', 'тенге': 'KZT', tenge: 'KZT', kzt: 'KZT',
    '€': 'EUR', eur: 'EUR', '$': 'USD', usd: 'USD', '₽': 'RUB', rub: 'RUB', 'руб': 'RUB', 'руб.': 'RUB',
  };
  const cleaned = line.trim().replace(/^(?:цена|стоимость|price|preis)\s*[:=–—]?\s*/i, '');
  const token = '(?:₸|тг\\.?|тенге|tenge|kzt|€|eur|\\$|usd|₽|rub|руб\\.?)';
  const match = cleaned.match(new RegExp(`^(?:(${token})\\s*([0-9][0-9\\s.,]*?)|([0-9][0-9\\s.,]*?)\\s*(${token}))$`, 'i'));
  if (!match) return null;
  const currency = currencies[(match[1] ?? match[4]).toLowerCase()];
  const raw = (match[2] ?? match[3]).trim().replace(/[\u00a0\u202f]/g, ' ');
  let normalized: string;
  if (/^\d+$/.test(raw)) normalized = raw;
  else if (/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(raw)) normalized = raw.replace(/ /g, '').replace(',', '.');
  else if (/^\d+[.,]\d{1,2}$/.test(raw)) normalized = raw.replace(',', '.');
  else if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(raw)) normalized = raw.replace(/,/g, '');
  else if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(raw)) normalized = raw.replace(/\./g, '').replace(',', '.');
  else return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 1 && amount <= 100_000_000_000 ? { amount, currency } : null;
}
