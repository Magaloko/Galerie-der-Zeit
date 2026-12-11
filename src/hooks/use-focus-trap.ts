'use client';

import { useEffect, useRef, type RefObject } from 'react';

/* ──────────────────────────────────────────────────────────────────────────
 * useFocusTrap — hält den Tastatur-Fokus innerhalb eines Dialog-Containers,
 * solange `active` true ist. Ergänzt die bereits vorhandenen Dialog-Bausteine
 * (role="dialog" / aria-modal / ESC / Body-Scroll-Lock) um echtes Focus-Trapping.
 *
 *  - Aktivieren: merkt sich das zuvor fokussierte Element und setzt den Fokus in
 *    den Container (auf `initialFocus()` falls gesetzt, sonst erstes fokussierbares
 *    Element, sonst den Container selbst).
 *  - Tab / Shift+Tab zyklen innerhalb der fokussierbaren Elemente — kein Entkommen
 *    ins Hintergrund-DOM.
 *  - Deaktivieren/Unmount: gibt den Fokus auf das gemerkte Element zurück
 *    (`restoreFocus`, default true).
 *
 * Der Container muss `tabIndex={-1}` tragen, damit der Fallback-Fokus (leerer oder
 * noch nicht gemounteter Inhalt) greifen kann.
 *
 * Rückgabe: ref für den Dialog-Container (das Element mit role="dialog").
 * ────────────────────────────────────────────────────────────────────────── */

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),' +
  'select:not([disabled]),[tabindex]:not([tabindex="-1"])';

interface FocusTrapOptions {
  /** Liefert das Element, das beim Aktivieren den Fokus bekommt (sonst erstes
   *  fokussierbares). Als Funktion, um Ref-Varianz-Probleme zu vermeiden. */
  initialFocus?: () => HTMLElement | null;
  /** Fokus beim Schließen auf das vorher fokussierte Element zurückgeben (default true). */
  restoreFocus?: boolean;
}

export function useFocusTrap<T extends HTMLElement>(
  active: boolean,
  options: FocusTrapOptions = {},
): RefObject<T | null> {
  const containerRef = useRef<T>(null);
  // Optionen in einem Ref spiegeln, damit der Trap-Effekt nur an `active` hängt
  // (sonst würde er bei jedem Render neu laufen und den Fokus zurücksetzen).
  // Sync im Effekt statt während des Renders (React-Refs nicht im Render schreiben).
  const optsRef = useRef(options);
  useEffect(() => {
    optsRef.current = options;
  });

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const { initialFocus, restoreFocus = true } = optsRef.current;

    // Zuvor fokussiertes Element für den Restore merken.
    const zuvor = document.activeElement as HTMLElement | null;

    // Sichtbare, fokussierbare Elemente im Container (Reihenfolge = DOM-Reihenfolge).
    const sammleFokussierbare = (): HTMLElement[] =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0,
      );

    // Initial-Fokus im nächsten Frame (Container ist dann sicher gerendert/sichtbar).
    const raf = requestAnimationFrame(() => {
      const ziel = initialFocus?.() ?? sammleFokussierbare()[0] ?? container;
      ziel.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const fokussierbare = sammleFokussierbare();
      if (fokussierbare.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const erste = fokussierbare[0];
      const letzte = fokussierbare[fokussierbare.length - 1];
      const aktiv = document.activeElement;

      if (e.shiftKey) {
        if (aktiv === erste || !container.contains(aktiv)) {
          e.preventDefault();
          letzte.focus();
        }
      } else if (aktiv === letzte || !container.contains(aktiv)) {
        e.preventDefault();
        erste.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      if (restoreFocus && zuvor && typeof zuvor.focus === 'function') {
        zuvor.focus();
      }
    };
  }, [active]);

  return containerRef;
}
