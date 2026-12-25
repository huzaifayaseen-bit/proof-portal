CREATE TYPE projects_release_mode AS ENUM ('auto', 'manual');
CREATE TYPE projects_payment_status AS ENUM ('not_required', 'pending', 'paid');

ALTER TABLE projects
  ADD COLUMN brief text,
  ADD COLUMN agreed_deliverables text,
  ADD COLUMN due_date timestamptz,
  ADD COLUMN release_mode projects_release_mode NOT NULL DEFAULT 'auto',
  ADD COLUMN released_at timestamptz,
  ADD COLUMN released_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN payment_required boolean NOT NULL DEFAULT false,
  ADD COLUMN payment_status projects_payment_status NOT NULL DEFAULT 'not_required',
  ADD COLUMN payment_recorded_at timestamptz,
  ADD COLUMN payment_recorded_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN payment_note text;

ALTER TABLE projects
  ADD CONSTRAINT projects_brief_check CHECK (brief IS NULL OR length(brief) <= 4000),
  ADD CONSTRAINT projects_agreed_deliverables_check CHECK (agreed_deliverables IS NULL OR length(agreed_deliverables) <= 4000),
  ADD CONSTRAINT projects_payment_note_check CHECK (payment_note IS NULL OR length(payment_note) <= 500);

ALTER TABLE assets
  ADD COLUMN sort_order integer NOT NULL DEFAULT 1;

WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY created_at ASC, id ASC) AS rn
  FROM assets
)
UPDATE assets SET sort_order = ordered.rn FROM ordered WHERE assets.id = ordered.id;

ALTER TABLE assets
  ADD CONSTRAINT assets_sort_order_check CHECK (sort_order >= 1);

CREATE INDEX assets_order_idx ON assets (workspace_id, project_id, sort_order, created_at);

ALTER TABLE review_links
  ADD COLUMN first_accessed_at timestamptz;

CREATE TYPE project_events_event_type AS ENUM (
  'project_created',
  'version_published',
  'pages_reordered',
  'review_link_created',
  'review_link_opened',
  'comment_added',
  'revision_requested',
  'project_approved',
  'payment_recorded',
  'files_released',
  'downloads_lock_changed'
);

CREATE TYPE project_events_actor_type AS ENUM ('studio', 'client', 'system');

CREATE TABLE project_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  event_type project_events_event_type NOT NULL,
  actor_type project_events_actor_type NOT NULL,
  actor_name text NOT NULL,
  CHECK (length(actor_name) BETWEEN 1 AND 120),
  summary text NOT NULL,
  CHECK (length(summary) BETWEEN 1 AND 500),
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects (workspace_id, id) ON DELETE NO ACTION
);

CREATE INDEX project_events_scope_idx ON project_events (workspace_id, project_id, created_at DESC);
