import { describe, expect, it } from "vitest";
import { stripeSessionDecision } from "../checkout/stripe-session";

describe("stripeSessionDecision", () => {
  it("replayed nur offene Sessions mit URL", () => {
    expect(stripeSessionDecision({ status: "open", url: "https://checkout.stripe.test/cs_1" })).toBe("open");
    expect(stripeSessionDecision({ status: "open", url: null })).toBe("invalid");
  });

  it("trennt vollständige und abgelaufene Sessions", () => {
    expect(stripeSessionDecision({ status: "complete", url: null })).toBe("complete");
    expect(stripeSessionDecision({ status: "expired", url: null })).toBe("expired");
  });
});
