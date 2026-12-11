import Link from "next/link";
import { TelegramAuthGate } from "../../auth-gate";

export default function OrderNotFound() {
  return (
    <TelegramAuthGate>
      <main className="space-y-3 p-5 text-[var(--tg-app-text)]">
        <h1 className="text-2xl text-current">Order unavailable</h1>
        <p>Open the list to view your orders.</p>
        <Link href="/tg/orders" className="inline-flex min-h-11 items-center font-semibold underline">My Orders</Link>
      </main>
    </TelegramAuthGate>
  );
}
