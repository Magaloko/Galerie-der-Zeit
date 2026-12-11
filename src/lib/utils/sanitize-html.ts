import DOMPurify from "isomorphic-dompurify";

/**
 * Sanitisiert **vertrauenswürdiges Admin-HTML** (Hero-Slides mit `inhalt_html`,
 * Landing-Builder `html`-Block). Nur Admins können dieses HTML eingeben — die
 * zugehörigen Server-Actions sind admin-guarded —, deshalb ist das Profil
 * bewusst permissiver als `markdownToHtml` (das eine enge Whitelist nutzt):
 *
 * - **Erlaubt:** Layout-/Text-Tags (div, span, section, figure, h1–h6, p, ul/ol,
 *   table …), Bilder (`img`), Links (`a`) sowie `class`- und `style`-Attribute,
 *   damit eingefügtes Design-HTML mit Inline-Styles funktioniert.
 * - **Entfernt (immer):** ausführbares/aktives Markup — `script`, `style`-Tags
 *   (kein globales CSS-Leak), `iframe`/`object`/`embed`, `form`/`input`,
 *   `link`/`meta`/`base` sowie alle `on*`-Event-Handler (DOMPurify-Default).
 *
 * Output ist für `dangerouslySetInnerHTML` geeignet.
 */
export function sanitizeAdminHtml(html: string | null | undefined): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, {
    // on*-Handler und unbekannte Attribute werden bereits per Default entfernt;
    // hier zusätzlich aktive/seiten-globale Tags hart verbieten.
    FORBID_TAGS: [
      "script", "style", "iframe", "object", "embed",
      "form", "input", "textarea", "select", "link", "meta", "base",
    ],
    ALLOW_DATA_ATTR: false,
  });
}
