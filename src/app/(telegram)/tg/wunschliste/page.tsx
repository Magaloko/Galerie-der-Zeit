import { TelegramAuthGate } from "../auth-gate";
import { WunschlisteClient } from "./wunschliste-client";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Saved · Galerie der Zeit",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/wunschliste — Mini-App Wishlist
 *
 * Backend: registrierte Kunden verwenden eine kontogebundene Wunschliste,
 * Gäste das anonyme wl_token-Cookie. Die aktive Telegram-Identität wird
 * ausdrücklich gewählt; eine andere Web-Anmeldung überschreibt sie nicht.
 * ────────────────────────────────────────────────────────────────────────── */
export default function TgWunschlistePage() {
  return (
    <TelegramAuthGate>
      <WunschlisteClient />
    </TelegramAuthGate>
  );
}
