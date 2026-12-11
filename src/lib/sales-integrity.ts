const ORDER_ONLY_PRODUCT_MUTATIONS = new Set(["verkauft"]);

export const DIREKTER_VERKAUF_GESPERRT_FEHLER =
  "Legacy-Verkaufsstatus ist nur lesbar; Verfügbarkeit wird über Bestellung und Inventory geführt";

export class DirekteVerkauftMutationError extends Error {
  readonly code = "DIRECT_SOLD_MUTATION_BLOCKED";

  constructor() {
    super(DIREKTER_VERKAUF_GESPERRT_FEHLER);
    this.name = "DirekteVerkauftMutationError";
  }
}

/** Erkennt alte Action-/API-Bezeichner, die direkt das Legacy-Flag schreiben. */
export function produktMutationBrauchtOrder(action: string): boolean {
  return ORDER_ONLY_PRODUCT_MUTATIONS.has(action);
}

/**
 * Zentrale Runtime-Grenze für ungeprüfte Alt-Clients und interne Direktaufrufe.
 * Bei Neuanlage darf ausschließlich der unveränderliche Initialwert false gesetzt
 * werden; bestehende Produkte dürfen das Legacy-Flag redaktionell nie verändern.
 */
export function assertKeineDirekteVerkauftMutation(
  payload: object,
  options: { initialFalseErlaubt?: boolean } = {},
): void {
  if (!Object.prototype.hasOwnProperty.call(payload, "verkauft")) return;
  const verkauft = (payload as { verkauft?: unknown }).verkauft;
  if (options.initialFalseErlaubt && verkauft === false) return;
  throw new DirekteVerkauftMutationError();
}
