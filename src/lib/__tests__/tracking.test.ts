import { describe, expect, it } from "vitest";
import {
  TRACKING_EVENT_NAMES,
  sanitizeTrackingPayload,
  validateTrackingEvent,
} from "../tracking";

describe("tracking taxonomy", () => {
  it("accepts every approved operating event", () => {
    for (const typ of TRACKING_EVENT_NAMES) {
      const result = validateTrackingEvent({ typ });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.typ).toBe(typ);
    }
  });

  it("rejects unknown event names before they reach crm_events", () => {
    const result = validateTrackingEvent({
      typ: "lead.status_change",
      daten: { product_id: "p1" },
    });

    expect(result.success).toBe(false);
  });

  it("keeps only approved payload keys and removes raw browser identifiers", () => {
    const payload = sanitizeTrackingPayload({
      product_id: "6f49bce4-d7bb-4fb2-85d1-cf852038882a",
      category_id: 4,
      order_id: "41987222-3bd1-4678-a6ac-32f1f13fbd12",
      value: 12500,
      currency: "KZT",
      channel: "shop",
      source: "product-detail",
      utm_source: "instagram",
      utm_medium: "story",
      utm_campaign: "august",
      referral_code: "MAG123",
      session_id: "session-1",
      ip: "203.0.113.1",
      user_agent: "Mozilla/5.0",
      email: "kunde@example.test",
      anything: "else",
    });

    expect(payload).toEqual({
      product_id: "6f49bce4-d7bb-4fb2-85d1-cf852038882a",
      category_id: 4,
      order_id: "41987222-3bd1-4678-a6ac-32f1f13fbd12",
      value: 12500,
      currency: "KZT",
      channel: "shop",
      source: "product-detail",
      utm_source: "instagram",
      utm_medium: "story",
      utm_campaign: "august",
      referral_code: "MAG123",
      session_id: "session-1",
    });
  });

  it("drops invalid enum and monetary values from otherwise valid payloads", () => {
    const payload = sanitizeTrackingPayload({
      value: -1,
      currency: "CHF",
      channel: "terminal",
      category_id: 0,
      source: "  katalog  ",
    });

    expect(payload).toEqual({ source: "katalog" });
  });
});