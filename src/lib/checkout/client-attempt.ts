export interface CheckoutAttempt {
  fingerprint: string;
  key: string | null;
}

export function checkoutAttemptForPayload(
  previous: CheckoutAttempt | null,
  payload: unknown,
  createKey: () => string | null = () => null,
): CheckoutAttempt {
  const fingerprint = JSON.stringify(payload);
  if (previous?.fingerprint === fingerprint) return previous;
  return { fingerprint, key: createKey() };
}
