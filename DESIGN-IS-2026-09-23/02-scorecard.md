# Dieter Rams scorecard

Scoring uses the required 0–3 anchors, the lower score on ties, and the worst representative instance rather than an average.

1. **Good design is innovative — Score: 1/3**
   Evidence: The editor is a conventional exhaustive web form with pills placed inside a Telegram shell, with no mobile task sequencing or use of Telegram's native primary-action pattern ([E1](01-evidence.md#e1--primary-flow-and-structure), [E2](01-evidence.md#e2--mobile-hierarchy-and-navigation)).
   Justification: It varies familiar form controls but does not clearly improve the established mobile editor pattern.

2. **Good design makes a product useful — Score: 1/3**
   Evidence: The task is technically supported, but actions come after a long form, the readiness guidance is late, navigation competes with editing, and Publish can omit current edits ([E1](01-evidence.md#e1--primary-flow-and-structure), [E2](01-evidence.md#e2--mobile-hierarchy-and-navigation), [E5](01-evidence.md#e5--copy-feedback-and-honesty)).
   Justification: Employees can complete the task only through unnecessary scrolling and an undisclosed save-then-publish detour.

3. **Good design is aesthetic — Score: 1/3**
   Evidence: The screenshot has a coherent cobalt/coral intent, but mixed white surfaces and white text create one jarring failure, with square fields, pill chips, microtype, and weak grouping on the same surface ([E3](01-evidence.md#e3--visual-system-and-dark-mode-failure)).
   Justification: A visible system exists, but the mixed-theme failure alone meets the rubric's one-jarring-violation threshold.

4. **Good design makes a product understandable — Score: 0/3**
   Evidence: No Save/Publish action is visible in the first viewport, Publish/Hide are unlabeled eye icons, the title looks like non-editable display text, and selected pills are conveyed only by color ([E2](01-evidence.md#e2--mobile-hierarchy-and-navigation), [E4](01-evidence.md#e4--states-and-accessibility)).
   Justification: The primary action and several primary controls are not identifiable without prior knowledge or scrolling.

5. **Good design is unobtrusive — Score: 1/3**
   Evidence: The large empty upload square, bright fields, duplicate back controls, fixed four-tab chrome, and tracked micro-headings compete with product content ([E2](01-evidence.md#e2--mobile-hierarchy-and-navigation), [E3](01-evidence.md#e3--visual-system-and-dark-mode-failure)).
   Justification: Interface chrome and styling repeatedly pull attention away from the product being edited.

6. **Good design is honest — Score: 1/3**
   Evidence: Publish appears to publish the current editor state but saves only four fields; unpublish ignores failure, while destructive image deletion has no confirmation ([E5](01-evidence.md#e5--copy-feedback-and-honesty)).
   Justification: The Publish label-to-behavior mismatch can cause meaningful unsaved work, although no commercial dark pattern was found.

7. **Good design is long-lasting — Score: 3/3**
   Evidence: The restrained cobalt/coral palette, serif product title, and absence of gradients, novelty motion, or skeuomorphic decoration have no clear year-specific trend marker (`src/app/globals.css:40`, `src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx:164`).
   Justification: The visual language itself can age well once its execution and hierarchy are corrected.

8. **Good design is thorough down to the last detail — Score: 1/3**
   Evidence: Empty/loading/error/success/focus/disabled states exist, but focus is suppressed on the title, disabled styling is inconsistent, feedback is inaccessible and fleeting, controls lack names/selected semantics, and touch targets are undersized ([E4](01-evidence.md#e4--states-and-accessibility)).
   Justification: At least three required state families are materially rough, which matches the 1/3 anchor.

9. **Good design is environmentally friendly — Score: 0/3**
   Evidence: The common shell delivers roughly 1.08–1.13 MB decoded JavaScript plus 13 font preloads, loads all Instagram posts into this page, and the shipped screen visibly ignores a coherent dark mode ([E3](01-evidence.md#e3--visual-system-and-dark-mode-failure), [E6](01-evidence.md#e6--weight-network-and-attention)).
   Justification: The rubric assigns 0 when dark mode is ignored, independently of the otherwise sub-2 MB script weight.

10. **Good design is as little design as possible — Score: 1/3**
    Evidence: At least four removable or separable elements burden the primary edit task: duplicate back control, persistent global tabs during editing, Instagram association on the same page, and always-expanded presets/advanced attributes ([E1](01-evidence.md#e1--primary-flow-and-structure), [E2](01-evidence.md#e2--mobile-hierarchy-and-navigation)).
    Justification: Four removable elements place the screen in the rubric's 3–5 range.

## Total: 10/30

