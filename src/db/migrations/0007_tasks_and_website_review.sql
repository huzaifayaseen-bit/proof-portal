ALTER TYPE assets_media_type ADD VALUE IF NOT EXISTS 'website';

ALTER TABLE asset_versions
  ADD COLUMN website_url text CHECK (website_url IS NULL OR length(website_url) <= 2000);

ALTER TABLE annotations
  ADD COLUMN assignee_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN due_date timestamptz,
  ADD COLUMN viewport text CHECK (viewport IS NULL OR viewport IN ('desktop', 'tablet', 'mobile'));

CREATE INDEX IF NOT EXISTS annotations_tasks_scope_idx
  ON annotations (workspace_id, status, assignee_user_id, created_at);
