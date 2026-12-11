import { setAdminViewAction } from "@/app/app/view-actions";
import type { AdminView } from "@/lib/admin-view";

/* ──────────────────────────────────────────────────────────────────────────
 * ViewSwitch — App ↔ Klассик als Segment-Schalter.
 *
 * Beide Zustände sind sichtbar; die aktive Option ist ein deaktivierter Submit,
 * die inaktive submittet ihren Ziel-View über die Server-Action (Cookie +
 * Redirect, kein Client-JS nötig).
 * ────────────────────────────────────────────────────────────────────────── */
const LABELS: Record<AdminView, string> = { app: "Прил.", classic: "Классик" };
const ORDER: AdminView[] = ["app", "classic"];

export function ViewSwitch({ current }: { current: AdminView }) {
  return (
    <form action={setAdminViewAction} className="seg-switch" aria-label="Переключить вид">
      {ORDER.map((v) => {
        const active = v === current;
        // Aktive Option: fokussierbarer, NICHT-submittender Button (type="button")
        // statt disabled → bleibt in der Tab-Reihenfolge und kommuniziert via
        // aria-current „ausgewählt" (nicht „nicht verfügbar"). Inaktive submittet
        // ihren Ziel-View über die Server-Action.
        return (
          <button
            key={v}
            type={active ? "button" : "submit"}
            name="view"
            value={v}
            aria-current={active ? "page" : undefined}
            title={active ? undefined : `Перейти: ${LABELS[v]}`}
            className={`seg-switch__opt${active ? " seg-switch__opt--active" : ""}`}
          >
            {LABELS[v]}
          </button>
        );
      })}
    </form>
  );
}
