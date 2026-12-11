import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/* ──────────────────────────────────────────────────────────────────────────
 * BackLink — einheitliche „Zurück"-Pille (.back-pill).
 *
 * Ersetzt die blassen Breadcrumb-Zurück-Links (ChevronLeft + Text) zur
 * übergeordneten Route. Server- und Client-tauglich (nur next/link). Ein
 * etwaiges nachfolgendes Breadcrumb-Kontext-Segment („/ aktueller Titel")
 * bleibt Sache der jeweiligen Seite.
 * ────────────────────────────────────────────────────────────────────────── */
export function BackLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={`back-pill ${className}`.trim()}>
      <ChevronLeft className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2.2} />
      {children}
    </Link>
  );
}
