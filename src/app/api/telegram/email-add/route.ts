import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyInitData, loadBotTokenForAuth } from "@/lib/telegram/webapp-auth";
import { resolveTelegramIdentity } from "@/lib/telegram/role-resolver";
import { customerEmailHinzufuegen } from "@/lib/db/customer-telegram";
import { rateLimitAsync, getClientIp, tooManyRequestsResponse } from "@/lib/utils/rate-limit";
import { sendEmailStrict } from "@/lib/email";
import { emailBestaetigungMail } from "@/lib/email/customer-templates";
import { siteUrl } from "@/lib/site-url";

export const dynamic     = "force-dynamic";
export const maxDuration = 10;

const Schema = z.object({
  initData: z.string().min(20),
  email:    z.string().email(),
});

/* ──────────────────────────────────────────────────────────────────────────
 * POST /api/telegram/email-add
 *
 * Ein Telegram-first-Kunde ergänzt seine E-Mail im Profil.
 *  - E-Mail frei    → wird direkt am eigenen Konto gesetzt (unbestätigt).
 *  - E-Mail vergeben → { status: "claim-required" }: gehört einem bestehenden
 *    Web-Account. Der Client startet dann den Claim-Flow (/claim-init), der per
 *    Magic-Link bestätigt und die Konten zusammenführt (kein Auto-Merge).
 *
 * Rate-Limit: 5/10min/IP.
 * ────────────────────────────────────────────────────────────────────────── */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await rateLimitAsync(`tg-email-add:${ip}`, 5, 10 * 60 * 1000);
  if (!rl.erlaubt) return tooManyRequestsResponse(rl);

  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 422 });

  const botToken = await loadBotTokenForAuth();
  if (!botToken) return NextResponse.json({ error: "Bot is not configured on the server" }, { status: 503 });

  const valid = verifyInitData(parsed.data.initData, botToken);
  if (!valid) {
    return NextResponse.json(
      { error: "Invalid Telegram signature. Please close and reopen the Mini App." },
      { status: 401 },
    );
  }

  const identity = await resolveTelegramIdentity(valid.user.id).catch(() => null);
  if (!identity || identity.role !== "customer" || !identity.customer) {
    return NextResponse.json({ error: "Please create a profile first." }, { status: 403 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const mailLimit = await rateLimitAsync(`tg-email-confirm:${email}`, 2, 60 * 60 * 1000);
  if (!mailLimit.erlaubt) return tooManyRequestsResponse(mailLimit);
  const res = await customerEmailHinzufuegen(identity.customer.id, email);
  if (res.ok) {
    if (res.token) {
      try {
        await sendEmailStrict({
          to: [{ email }], subject: "Confirm your email · Galerie der Zeit",
          htmlContent: emailBestaetigungMail(identity.customer.vorname ?? "", siteUrl(`/kunde/bestaetigt?token=${res.token}`)),
          tags: ["customer-confirm"],
        });
      } catch {
        return NextResponse.json({ error: "Could not send confirmation email. Your email has not been linked yet. Please try again later." }, { status: 503 });
      }
      return NextResponse.json({ ok: true, status: "confirmation-required" });
    }
    return NextResponse.json({ ok: true, status: "added" });
  }
  if (res.reason === "taken") {
    // Belongs to an existing account -> client starts Claim-Flow.
    return NextResponse.json({ ok: true, status: "claim-required" });
  }
  if (res.reason === "already-set") {
    return NextResponse.json({ error: "Email is already set. Contact our curator to change it." }, { status: 409 });
  }
  return NextResponse.json({ error: "Could not save changes. Please try again later." }, { status: 500 });
}
