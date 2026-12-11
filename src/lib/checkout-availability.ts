/**
 * Gemeinsame frühe Checkout-Semantik für manuelle Produkt-Holds.
 * Die transaktionale SQL-Prüfung in orderErstellen bleibt die finale
 * Race-sichere Quelle der Wahrheit.
 */
export const INVENTORY_UNAVAILABLE_CODE = "INVENTORY_UNAVAILABLE" as const;

export function inventoryKonflikt(message: string) {
  return {
    status: 409 as const,
    body: { error: message, code: INVENTORY_UNAVAILABLE_CODE },
  };
}

export function produktHoldIstAktiv(
  reserviertBis: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!reserviertBis) return false;
  const timestamp = reserviertBis instanceof Date
    ? reserviertBis.getTime()
    : Date.parse(reserviertBis);
  return Number.isFinite(timestamp) && timestamp > now.getTime();
}
