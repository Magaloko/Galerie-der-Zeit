import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Passwordless Telegram-only account creation without an email address is disabled.
 * Users sign in with Google or create an account with an email address and password.
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Passwordless Telegram-only registration is disabled. Please sign in with Google or create an account with your email address.",
    },
    { status: 410 },
  );
}
