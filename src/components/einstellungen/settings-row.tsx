import Link from "next/link";
import { ChevronRight } from "lucide-react";

/* ──────────────────────────────────────────────────────────────────────────
 * SettingsRow — kompakte Einstellungs-Zeile (.settings-row).
 *
 * Ersetzt die früheren großen Kachel-Links: Coral-Icon · Titel · optionale
 * einzeilige Desc · rechts Chevron (oder Coral-Badge bei `badge > 0`).
 * Server-Component (nur next/link).
 * ────────────────────────────────────────────────────────────────────────── */
export function SettingsRow({
  href,
  icon: Icon,
  title,
  desc,
  badge,
}: {
  href:   string;
  icon:   React.ElementType;
  title:  string;
  desc?:  string;
  badge?: number;
}) {
  return (
    <Link href={href} className="settings-row">
      <Icon className="settings-row__icon" />
      <span className="settings-row__body">
        <span className="settings-row__title">{title}</span>
        {desc && <span className="settings-row__desc">{desc}</span>}
      </span>
      {badge != null && badge > 0 ? (
        <span className="app-badge">{badge > 9 ? "9+" : badge}</span>
      ) : (
        <ChevronRight className="settings-row__chev" />
      )}
    </Link>
  );
}
