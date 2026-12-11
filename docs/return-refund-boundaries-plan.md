# P0-Plan: Return-/Refund-Grenzen

Stand: 2026-07-13

## Zielinvarianten

1. Returns sind nur für bezahlte, erfüllte, abgeschlossene oder bereits teilweise refundierte Orders zulässig.
2. Explizite Teilmengen sind pro Order-Item auswählbar. Die kumulierte aktive Return-Menge überschreitet nie die gekaufte Menge; operative `rejected`-/`cancelled`-Transitions geben ihr Budget frei.
3. Der geplante Refund überschreitet weder den Warenwert der Return-Items noch den Order-Gesamtbetrag.
4. Ein Refund ist erst nach Wareneingang (`received`) zulässig.
5. Erfolgreiche Refunds überschreiten kumuliert weder das Return-Entitlement noch den Order-Gesamtbetrag.
6. Teilrefunds lassen Return und Order fachlich offen; erst das vollständig ausgeschöpfte Budget setzt `refunded`.
7. Jeder Refund trägt einen stabilen Operation-Key; dadurch ist auch ein referenzloser Retry nach Post-Commit-Fehler idempotent.
8. Provider-Referenzen sind providerweit global eindeutig und werden vor der DB-Unique-Regel per Advisory-Lock serialisiert.
9. Ein voll refundierter Return kann später restocked werden, ohne seinen terminalen Refundstatus zu verlieren.
10. Ein Teilrefund bleibt im Operations Cockpit mit dem tatsächlich offenen Restbetrag sichtbar.
11. Parallele Return-/Refund-Aufrufe werden über Order-/Return-Row-Locks serialisiert.
12. Fehler rollen Records und Statusänderungen vollständig zurück.

## Umsetzung

1. Reale PostgreSQL-Integrationstests für Mengen-, Status-, Betrags-, Replay- und Parallelitätsgrenzen ergänzen.
2. Return-Erstellung mit expliziten Item-Teilmengen unter Order-Lock gegen bereits beanspruchte aktive Mengen und Refund-Werte rechnen.
3. Refund-Erstellung unter Return- und Order-Lock gegen kumulierte erfolgreiche Refunds rechnen.
4. Operation-Key pro Return DB-seitig eindeutig speichern; Provider-Referenz global auflösen und eindeutig erzwingen.
5. Cancel-/Reject-Transitions sowie Deferred-Restock operativ in Action und UI anbieten.
6. Return-/Order-Status nur bei vollständig ausgeschöpftem Budget terminal setzen.
7. ActionResult-Verträge und Dokumentation synchronisieren.

## Gates

- fokussierte PostgreSQL-Suite
- vollständige DB-/Unit-Suite ohne Skips
- `npx tsc --noEmit`
- ESLint
- Next.js-Produktionsbuild
- unabhängiger Concurrency-/Security-Review
- lokale Commits; kein Push/Deploy
