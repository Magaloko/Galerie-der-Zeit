import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import reactHooks from "eslint-plugin-react-hooks";

/* ──────────────────────────────────────────────────────────────────────────
 * ESLint Flat-Config (Next.js 16 — `next lint` ist entfernt, ESLint läuft
 * eigenständig via CLI: `npm run lint`). Basis: eslint-config-next/core-web-vitals
 * (Next- + React- + React-Hooks-Regeln). Bewusst OHNE eslint-config-next/typescript
 * (type-aware Regeln) gehalten — non-breaking; `tsc --noEmit` deckt die Typprüfung ab.
 * Der `next build` lintet NICHT (Next-16-Verhalten), Lint ist also rein additiv.
 * ────────────────────────────────────────────────────────────────────────── */

export default defineConfig([
  ...nextVitals,
  {
    plugins: { "react-hooks": reactHooks },
    rules: {
      // eslint-plugin-react-hooks v6 (in eslint-config-next 16) bringt neue,
      // sehr strenge React-Compiler-Regeln mit. Dieser Code wurde VOR dem
      // React-Compiler geschrieben — die folgenden Regeln sind Optimierungs-/
      // Stil-Hinweise (keine Korrektheits-Bugs) und feuern breit. Sie als Error
      // zu führen würde `npm run lint` dauerhaft rot machen UND einen verbotenen
      // Pauschal-Refactor erzwingen. Daher bewusst auf "warn" (sichtbar als
      // Backlog, ohne den Lint-Exit zu brechen). Einzeln + gezielt aufräumen.
      // Echte Korrektheits-Regeln (rules-of-hooks, refs, no-html-link-for-pages)
      // bleiben auf Error.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  // Default-Ignores von eslint-config-next + projektspezifische Pfade.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "public/**",
  ]),
]);
