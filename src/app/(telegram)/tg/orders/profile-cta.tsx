import Link from "next/link";

export function OrderProfileCTA() {
  return (
    <section className="space-y-2 border border-[var(--tg-app-border)] bg-[var(--tg-app-surface)] p-5 text-[var(--tg-app-text)]">
      <h2 className="text-lg text-current">Open Your Profile</h2>
      <p className="text-sm">Create a profile in Telegram or link your website account to view your orders.</p>
      <Link href="/tg/profil" className="inline-flex min-h-11 items-center font-semibold underline">My Profile</Link>
    </section>
  );
}
