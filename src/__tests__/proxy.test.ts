import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/config", () => ({
  auth: <T>(handler: T) => handler,
}));

import proxy from "@/proxy";

describe("operator login redirect", () => {
  it("allows a logged-out email recipient to open their Telegram confirmation token", async () => {
    const request = new NextRequest("https://galerie.example/kunde/telegram-claim?token=synthetic-email-token");
    Object.assign(request, { auth: null });
    const response = await (proxy as unknown as (req: NextRequest) => Response | Promise<Response>)(request);
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });
  it("preserves the query string in the login callback", async () => {
    const request = new NextRequest(
      "https://galerie.example/app/produkte/neu?copy=1",
    );
    Object.assign(request, { auth: null });

    const response = await (proxy as unknown as (
      req: NextRequest,
    ) => Promise<Response> | Response)(request);

    expect(response.headers.get("location")).toBe(
      "https://galerie.example/login?callbackUrl=%2Fapp%2Fprodukte%2Fneu%3Fcopy%3D1",
    );
  });

  it("does not rate-limit repeated GET requests for the login page", async () => {
    const responses = await Promise.all(
      Array.from({ length: 12 }, () => {
        const request = new NextRequest("https://galerie.example/login", {
          headers: {
            "user-agent": "telegram-webview-regression",
            "x-forwarded-for": "203.0.113.42",
          },
        });
        Object.assign(request, { auth: null });
        return (proxy as unknown as (
          req: NextRequest,
        ) => Promise<Response> | Response)(request);
      }),
    );

    expect(responses.every(response => response.status !== 429)).toBe(true);
  });

  it("continues to rate-limit repeated POST login attempts", async () => {
    const responses = await Promise.all(
      Array.from({ length: 11 }, () => {
        const request = new NextRequest("https://galerie.example/login", {
          method: "POST",
          headers: {
            "user-agent": "login-attempt-regression",
            "x-forwarded-for": "203.0.113.43",
          },
        });
        Object.assign(request, { auth: null });
        return (proxy as unknown as (
          req: NextRequest,
        ) => Promise<Response> | Response)(request);
      }),
    );

    expect(responses.at(-1)?.status).toBe(429);
  });
});
