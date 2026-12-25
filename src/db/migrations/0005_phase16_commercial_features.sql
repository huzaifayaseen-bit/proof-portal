ALTER TYPE assets_media_type ADD VALUE IF NOT EXISTS 'pdf';
ALTER TYPE notification_events_event_type ADD VALUE IF NOT EXISTS 'review_reminder';
ALTER TYPE project_events_event_type ADD VALUE IF NOT EXISTS 'reminder_sent';

CREATE TYPE annotations_markup_kind AS ENUM ('pin', 'rect', 'arrow', 'freehand');
CREATE TYPE annotations_visibility AS ENUM ('public', 'internal');
CREATE TYPE workspace_webhooks_provider AS ENUM ('slack', 'discord');

ALTER TABLE workspaces
  ADD COLUMN brand_logo_id uuid,
  ADD COLUMN brand_accent_color text CHECK (brand_accent_color IS NULL OR brand_accent_color ~ '^#[0-9a-fA-F]{6}$'),
  ADD COLUMN hide_powered_by_badge boolean NOT NULL DEFAULT false;

ALTER TABLE projects
  ADD COLUMN reminder_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN reminder_interval_days integer NOT NULL DEFAULT 3 CHECK (reminder_interval_days BETWEEN 1 AND 30),
  ADD COLUMN reminder_max_count integer NOT NULL DEFAULT 3 CHECK (reminder_max_count BETWEEN 1 AND 10),
  ADD COLUMN reminder_recipient_email text CHECK (reminder_recipient_email IS NULL OR (reminder_recipient_email = lower(reminder_recipient_email) AND reminder_recipient_email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$')),
  ADD COLUMN last_reminded_at timestamptz,
  ADD COLUMN reminders_sent_count integer NOT NULL DEFAULT 0 CHECK (reminders_sent_count >= 0),
  ADD COLUMN payment_url text CHECK (payment_url IS NULL OR length(payment_url) <= 2000),
  ADD COLUMN payment_amount_label text CHECK (payment_amount_label IS NULL OR length(payment_amount_label) <= 80),
  ADD COLUMN payment_instructions text CHECK (payment_instructions IS NULL OR length(payment_instructions) <= 1000);

ALTER TABLE asset_versions
  ADD COLUMN page_count integer CHECK (page_count IS NULL OR page_count >= 1),
  ADD COLUMN page_previews jsonb,
  ADD COLUMN original_sha256 text CHECK (original_sha256 IS NULL OR original_sha256 ~ '^[0-9a-f]{64}$');

ALTER TABLE review_links
  ADD COLUMN passphrase_hash text;

ALTER TABLE annotations
  ADD COLUMN page_number integer NOT NULL DEFAULT 1 CHECK (page_number >= 1),
  ADD COLUMN markup_kind annotations_markup_kind NOT NULL DEFAULT 'pin',
  ADD COLUMN markup_data jsonb,
  ADD COLUMN visibility annotations_visibility NOT NULL DEFAULT 'public';

CREATE TABLE approval_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id uuid NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  workspace_name text NOT NULL,
  project_title text NOT NULL,
  client_name text NOT NULL,
  client_email text,
  agreed_deliverables text,
  approved_by_name text NOT NULL,
  approved_at timestamptz NOT NULL,
  reviewer_ip_hash text,
  reviewer_ua_hash text,
  items jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE NO ACTION
);

CREATE TABLE workspace_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  provider workspace_webhooks_provider NOT NULL,
  webhook_url text NOT NULL,
  events jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
