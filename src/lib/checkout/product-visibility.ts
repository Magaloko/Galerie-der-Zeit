import type { CustomerType } from "@/types/commerce";

export type CheckoutProduktSichtbarkeit = "visible" | "teaser" | "hidden";

/**
 * Zentrale Kaufregel für die öffentliche Checkout-Pipeline.
 * `teaser` ist ein B2B-Schaufenster: sichtbar für alle, kaufbar nur nach Freigabe.
 */
export function produktImCheckoutKaufbar(
  sichtbarkeit: CheckoutProduktSichtbarkeit,
  customerType: CustomerType,
): boolean {
  if (sichtbarkeit === "hidden") return false;
  if (sichtbarkeit === "teaser") return customerType === "b2b_verified";
  return true;
}
