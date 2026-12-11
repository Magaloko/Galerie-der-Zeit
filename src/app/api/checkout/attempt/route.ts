import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import {
  CHECKOUT_CLIENT_COOKIE,
  checkoutIdempotencySecret,
  checkoutIdempotencySubject,
  isCheckoutGuestId,
  issueCheckoutIdempotencyKey,
} from "@/lib/checkout/idempotency";

export const dynamic = "force-dynamic";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export async function POST(req: NextRequest) {
  const session = await auth();
  const customerId = session?.user?.role === "customer" ? session.user.id : null;
  const rawGuestId = req.cookies.get(CHECKOUT_CLIENT_COOKIE)?.value ?? null;
  const existingGuestId = isCheckoutGuestId(rawGuestId) ? rawGuestId : null;
  const guestId = customerId ? null : (existingGuestId ?? randomUUID());
  const subject = checkoutIdempotencySubject(customerId, guestId);

  if (!subject) {
    return NextResponse.json({ error: "Checkout-Sitzung konnte nicht initialisiert werden" }, { status: 500 });
  }

  const idempotencyKey = issueCheckoutIdempotencyKey(
    subject,
    checkoutIdempotencySecret(),
  );
  const response = NextResponse.json({ idempotency_key: idempotencyKey });
  response.headers.set("Cache-Control", "no-store");

  if (!customerId && guestId !== existingGuestId) {
    response.cookies.set(CHECKOUT_CLIENT_COOKIE, guestId!, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });
  }

  return response;
}
