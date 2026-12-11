CREATE TABLE sebo.content_agent_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES sebo.benutzer(id),
  recipient_admin_id uuid REFERENCES sebo.benutzer(id),
  telegram_message_id bigint NOT NULL,
  topic text NOT NULL CHECK (length(topic) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','research_starting','research_running','building','ready','done','failed')),
  apify_run_id text,
  report_html text,
  pdf_mobile bytea,
  pdf_landscape bytea,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  UNIQUE(admin_id, telegram_message_id)
);
CREATE TABLE sebo.content_agent_deliveries (
  job_id uuid NOT NULL REFERENCES sebo.content_agent_jobs(id) ON DELETE CASCADE,
  admin_id uuid NOT NULL REFERENCES sebo.benutzer(id),
  kind text NOT NULL CHECK (kind IN ('html','mobile','landscape')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','uncertain')),
  PRIMARY KEY(job_id, admin_id, kind)
);
