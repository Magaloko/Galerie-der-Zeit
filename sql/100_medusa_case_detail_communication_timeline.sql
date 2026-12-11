-- ---------------------------------------------------------------------------
-- Migration 100: Medusa-style Case Detail / Communication Timeline
-- ---------------------------------------------------------------------------
-- Adds reusable internal reply templates for support-case detail pages.
-- Templates are suggestions only; no outbound customer message is sent.

CREATE TABLE IF NOT EXISTS sebo.support_case_reply_templates (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_key    VARCHAR(120) NOT NULL UNIQUE,
    category        VARCHAR(40) NOT NULL DEFAULT 'general'
                    CHECK (category IN ('general','order','payment','fulfillment','return','exchange','claim','webhook')),
    title           TEXT NOT NULL,
    subject         TEXT,
    body            TEXT NOT NULL,
    tags            TEXT[] NOT NULL DEFAULT '{}',
    aktiv           BOOLEAN NOT NULL DEFAULT true,
    metadata        JSONB NOT NULL DEFAULT '{}',
    erstellt_am     TIMESTAMPTZ NOT NULL DEFAULT now(),
    aktualisiert_am TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_case_reply_templates_category
  ON sebo.support_case_reply_templates(category, aktiv, aktualisiert_am DESC);

INSERT INTO sebo.support_case_reply_templates
  (template_key, category, title, subject, body, tags, metadata)
VALUES
  ('payment_pending', 'payment', 'Zahlung prüfen', 'Wir prüfen deine Zahlung',
   'Hallo {{customer_name}},\n\nwir prüfen deine Zahlung zu Bestellung {{order_number}} gerade intern. Sobald der Zahlungsstatus bestätigt ist, aktualisieren wir die Bestellung und melden uns kurz bei dir.\n\nViele Grüße\nGalerie du Temps',
   ARRAY['payment','status','manual-review'], '{"source":"migration_100"}'::jsonb),
  ('return_received', 'return', 'Retoure erhalten', 'Retoure zu {{order_number}} erhalten',
   'Hallo {{customer_name}},\n\nwir haben deine Retoure zu Bestellung {{order_number}} erhalten. Wir prüfen den Zustand und dokumentieren anschließend die nächsten Schritte im System.\n\nViele Grüße\nGalerie du Temps',
   ARRAY['return','received'], '{"source":"migration_100"}'::jsonb),
  ('refund_recorded', 'return', 'Refund intern erfasst', 'Rückerstattung zu {{order_number}}',
   'Hallo {{customer_name}},\n\ndie Rückerstattung zu Bestellung {{order_number}} wurde intern erfasst. Bitte beachte, dass die tatsächliche Zahlungsabwicklung je nach Zahlungsanbieter separat geprüft werden kann.\n\nViele Grüße\nGalerie du Temps',
   ARRAY['refund','manual-record'], '{"source":"migration_100"}'::jsonb),
  ('exchange_update', 'exchange', 'Exchange Update', 'Update zu deinem Umtausch',
   'Hallo {{customer_name}},\n\nkurzes Update zu deinem Umtausch für Bestellung {{order_number}}: Wir haben den Vorgang geprüft und dokumentieren die nächsten Schritte direkt in deinem Case.\n\nViele Grüße\nGalerie du Temps',
   ARRAY['exchange','update'], '{"source":"migration_100"}'::jsonb),
  ('claim_review', 'claim', 'Claim in Prüfung', 'Wir prüfen deinen Fall',
   'Hallo {{customer_name}},\n\nwir prüfen deinen Fall zu Bestellung {{order_number}}. Sobald die Prüfung abgeschlossen ist, erhältst du eine klare Rückmeldung mit der Entscheidung und den nächsten Schritten.\n\nViele Grüße\nGalerie du Temps',
   ARRAY['claim','review'], '{"source":"migration_100"}'::jsonb),
  ('webhook_delay', 'webhook', 'Technische Verzögerung', 'Technische Prüfung zu {{order_number}}',
   'Hallo {{customer_name}},\n\nbei Bestellung {{order_number}} prüfen wir aktuell eine technische Status-Aktualisierung. Es wurde keine automatische Zusatzaktion ausgelöst. Wir melden uns, sobald der Status sauber bestätigt ist.\n\nViele Grüße\nGalerie du Temps',
   ARRAY['webhook','delay','technical'], '{"source":"migration_100"}'::jsonb)
ON CONFLICT (template_key) DO NOTHING;
