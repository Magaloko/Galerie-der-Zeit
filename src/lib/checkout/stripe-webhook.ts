export type StripePaidSessionDecision =
  | { kind: "awaiting"; paymentIntent: string | null }
  | { kind: "reconcile"; paymentIntent: string | null; amountMatches: boolean; currencyMatches: boolean }
  | { kind: "mark_paid"; paymentIntent: string };

export type StripePaidTransition = "transitioned" | "already-paid" | "advanced";

export function stripePaidEffectsRequired(transition: StripePaidTransition): boolean {
  return transition !== "advanced";
}

export function stripePaidSessionDecision(
  session: {
    payment_status: string;
    payment_intent: string | { id: string } | null;
    amount_total: number | null;
    currency: string | null;
  },
  order: { total_cents: number; waehrung: string | null },
): StripePaidSessionDecision {
  const paymentIntent = typeof session.payment_intent === "string"
    ? session.payment_intent
    : session.payment_intent?.id ?? null;
  if (session.payment_status !== "paid") {
    return { kind: "awaiting", paymentIntent };
  }

  const amountMatches = session.amount_total === order.total_cents;
  const currencyMatches = session.currency?.toUpperCase() === (order.waehrung ?? "KZT").toUpperCase();
  if (!paymentIntent || !amountMatches || !currencyMatches) {
    return { kind: "reconcile", paymentIntent, amountMatches, currencyMatches };
  }
  return { kind: "mark_paid", paymentIntent };
}
