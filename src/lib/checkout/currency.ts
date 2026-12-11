import type { Currency } from "@/lib/utils/preis";

const SUPPORTED_CURRENCIES = new Set<Currency>(["KZT", "EUR", "USD", "RUB"]);

/** Akzeptiert ausschließlich kanonische, explizit unterstützte ISO-Codes. */
export function parseCheckoutCurrency(value: string | null | undefined): Currency | null {
  return typeof value === "string" && SUPPORTED_CURRENCIES.has(value as Currency)
    ? value as Currency
    : null;
}
