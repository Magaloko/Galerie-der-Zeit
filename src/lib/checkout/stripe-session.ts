export type StripeSessionDecision = "open" | "complete" | "expired" | "invalid";

export function stripeSessionDecision(session: {
  status: "open" | "complete" | "expired" | null;
  url: string | null;
}): StripeSessionDecision {
  if (session.status === "complete") return "complete";
  if (session.status === "expired") return "expired";
  if (session.status === "open" && typeof session.url === "string" && session.url.length > 0) {
    return "open";
  }
  return "invalid";
}
