import Link from "next/link";
import { TelegramAuthGate } from "../../auth-gate";

export default function ProductNotFound() {
  return (
    <TelegramAuthGate>
      <main className="space-y-3 p-5 text-[var(--tg-app-text)]">
        <h1 className="text-2xl text-current">Piece unavailable</h1>
        <p>Explore other pieces in our catalog.</p>
        <Link href="/tg" className="inline-flex min-h-11 items-center font-semibold underline">Back to Catalog</Link>
      </main>
    </TelegramAuthGate>
  );
}
