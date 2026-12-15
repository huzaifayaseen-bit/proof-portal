CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  CHECK (email = lower(email) AND email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'),
  name text NOT NULL,
  CHECK (length(name) between 1 and 120),
  password_hash text NOT NULL,
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  CHECK (length(name) between 2 and 100),
  slug text NOT NULL UNIQUE,
  CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  default_watermark_text text NOT NULL,
  CHECK (length(default_watermark_text) between 2 and 60),
  onboarding_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE cascade,
  token_hash text NOT NULL UNIQUE,
  active_workspace_id uuid REFERENCES workspaces(id) ON DELETE set null,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE cascade,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE workspace_members_role AS ENUM ('owner','admin','member');
CREATE TABLE workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE cascade,
  role workspace_members_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id,user_id)
);

CREATE TYPE workspace_invites_role AS ENUM ('admin','member');
CREATE TABLE workspace_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  email text NOT NULL,
  CHECK (email = lower(email) AND email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'),
  role workspace_invites_role NOT NULL,
  token_hash text NOT NULL UNIQUE,
  invited_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE no action,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE subscriptions_plan_tier AS ENUM ('trial','solo','studio');
CREATE TYPE subscriptions_billing_interval AS ENUM ('monthly','annual');
CREATE TYPE subscriptions_status AS ENUM ('trialing','active','past_due','canceled');
CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE cascade,
  plan_tier subscriptions_plan_tier NOT NULL,
  billing_interval subscriptions_billing_interval,
  status subscriptions_status NOT NULL,
  provider_customer_id text UNIQUE,
  provider_subscription_id text UNIQUE,
  current_period_end timestamptz,
  grace_ends_at timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE billing_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  workspace_id uuid REFERENCES workspaces(id) ON DELETE set null,
  payload_summary jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE projects_status AS ENUM ('draft','in_review','changes_requested','revision_limit_reached','approved','archived');
CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  title text NOT NULL,
  CHECK (length(title) between 2 and 140),
  client_name text NOT NULL,
  CHECK (length(client_name) between 1 and 120),
  client_email text,
  CHECK (client_email ~ '^[^@ ]+@[^@ ]+[.][^@ ]+$'),
  status projects_status NOT NULL,
  revision_limit integer NOT NULL DEFAULT 3,
  CHECK (revision_limit >= 1),
  revisions_used integer NOT NULL DEFAULT 0,
  CHECK (revisions_used >= 0),
  watermark_text text,
  downloads_locked boolean NOT NULL DEFAULT false,
  approved_at timestamptz,
  approved_by_name text,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE no action,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id,id)
);
CREATE INDEX projects_scope_idx ON projects (workspace_id,status,updated_at);

CREATE TYPE assets_media_type AS ENUM ('image','video');
CREATE TABLE assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE cascade,
  title text NOT NULL,
  CHECK (length(title) between 1 and 160),
  media_type assets_media_type NOT NULL,
  latest_version_number integer NOT NULL DEFAULT 1,
  CHECK (latest_version_number >= 1),
  approved_version_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,project_id) REFERENCES projects (workspace_id,id) ON DELETE no action,
  UNIQUE (workspace_id,project_id,id)
);
CREATE INDEX assets_scope_idx ON assets (workspace_id,project_id);

CREATE TYPE asset_versions_processing_status AS ENUM ('processing','ready','failed');
CREATE TABLE asset_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE cascade,
  asset_id uuid NOT NULL,
  version_number integer NOT NULL,
  CHECK (version_number >= 1),
  original_storage_key text NOT NULL,
  CHECK (original_storage_key LIKE 'masters/' || workspace_id || '/' || project_id || '/_%'),
  preview_storage_key text NOT NULL,
  CHECK (preview_storage_key LIKE 'previews/' || workspace_id || '/' || project_id || '/_%'),
  original_file_name text NOT NULL,
  original_mime_type text NOT NULL,
  original_size_bytes bigint NOT NULL,
  CHECK (original_size_bytes >= 0),
  preview_mime_type text NOT NULL,
  width integer,
  CHECK (width >= 1),
  height integer,
  CHECK (height >= 1),
  duration_ms integer,
  CHECK (duration_ms >= 0),
  processing_status asset_versions_processing_status NOT NULL,
  processing_error text,
  uploaded_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE no action,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,project_id) REFERENCES projects (workspace_id,id) ON DELETE no action,
  UNIQUE (workspace_id,project_id,id),
  FOREIGN KEY (workspace_id,project_id,asset_id) REFERENCES assets (workspace_id,project_id,id) ON DELETE cascade,
  UNIQUE (asset_id,version_number),
  UNIQUE (asset_id,id)
);

CREATE TABLE review_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE cascade,
  label text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  token_preview text NOT NULL,
  CHECK (length(token_preview)=6),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  downloads_locked boolean NOT NULL DEFAULT false,
  last_accessed_at timestamptz,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE no action,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,project_id) REFERENCES projects (workspace_id,id) ON DELETE no action,
  UNIQUE (workspace_id,project_id,id)
);

CREATE TABLE revision_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE cascade,
  round_number integer NOT NULL,
  CHECK (round_number >= 1),
  submitted_by_name text NOT NULL,
  summary_note text,
  review_link_id uuid REFERENCES review_links(id) ON DELETE set null,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,project_id) REFERENCES projects (workspace_id,id) ON DELETE no action,
  UNIQUE (workspace_id,project_id,id),
  FOREIGN KEY (workspace_id,project_id,review_link_id) REFERENCES review_links (workspace_id,project_id,id) ON DELETE no action,
  UNIQUE (project_id,round_number)
);

CREATE TYPE annotations_author_type AS ENUM ('studio','client');
CREATE TYPE annotations_status AS ENUM ('open','resolved');
CREATE TABLE annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE cascade,
  asset_version_id uuid NOT NULL,
  revision_round_id uuid REFERENCES revision_rounds(id) ON DELETE set null,
  author_type annotations_author_type NOT NULL,
  author_user_id uuid REFERENCES users(id) ON DELETE set null,
  author_name text NOT NULL,
  CHECK (length(author_name) between 1 and 80),
  author_email text,
  pin_number integer NOT NULL,
  CHECK (pin_number >= 1),
  x_percent real,
  CHECK (x_percent between 0 and 1),
  y_percent real,
  CHECK (y_percent between 0 and 1),
  timestamp_ms integer,
  CHECK (timestamp_ms >= 0),
  body text NOT NULL,
  CHECK (length(body) between 1 and 2000),
  status annotations_status NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,project_id) REFERENCES projects (workspace_id,id) ON DELETE no action,
  UNIQUE (workspace_id,id),
  FOREIGN KEY (workspace_id,project_id,asset_version_id) REFERENCES asset_versions (workspace_id,project_id,id) ON DELETE cascade,
  FOREIGN KEY (workspace_id,project_id,revision_round_id) REFERENCES revision_rounds (workspace_id,project_id,id) ON DELETE no action,
  UNIQUE (asset_version_id,pin_number)
);
CREATE INDEX annotations_scope_idx ON annotations (asset_version_id,created_at);

CREATE TYPE annotation_replies_author_type AS ENUM ('studio','client');
CREATE TABLE annotation_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  annotation_id uuid NOT NULL,
  author_type annotation_replies_author_type NOT NULL,
  author_user_id uuid REFERENCES users(id) ON DELETE set null,
  author_name text NOT NULL,
  CHECK (length(author_name) between 1 and 80),
  body text NOT NULL,
  CHECK (length(body) between 1 and 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,annotation_id) REFERENCES annotations (workspace_id,id) ON DELETE cascade
);

CREATE TYPE notification_events_event_type AS ENUM ('comment_added','revision_requested','version_published','project_approved','workspace_invite');
CREATE TYPE notification_events_status AS ENUM ('queued','sent','failed');
CREATE TABLE notification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE cascade,
  project_id uuid REFERENCES projects(id) ON DELETE set null,
  event_type notification_events_event_type NOT NULL,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  status notification_events_status NOT NULL,
  provider_message_id text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  FOREIGN KEY (workspace_id,project_id) REFERENCES projects (workspace_id,id) ON DELETE no action
);

-- Circular reference applied after both tables exist.
ALTER TABLE assets ADD FOREIGN KEY (id,approved_version_id) REFERENCES asset_versions(asset_id,id);
CREATE FUNCTION default_watermark() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.default_watermark_text := coalesce(NEW.default_watermark_text,left(NEW.name,60));
 RETURN NEW;
END $$;
CREATE TRIGGER workspace_watermark BEFORE INSERT ON workspaces FOR EACH ROW EXECUTE FUNCTION default_watermark();
