CREATE TABLE watermark_presets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
 settings jsonb NOT NULL,
 UNIQUE (workspace_id,id),
 UNIQUE (workspace_id,name)
);
ALTER TABLE workspaces ADD COLUMN default_preset_id uuid,
 ADD FOREIGN KEY (id, default_preset_id) REFERENCES watermark_presets(workspace_id,id);
ALTER TABLE projects ADD COLUMN watermark_preset_id uuid,
 ADD FOREIGN KEY (workspace_id, watermark_preset_id) REFERENCES watermark_presets(workspace_id,id);
ALTER TABLE asset_versions ADD COLUMN render_settings jsonb,
 ADD COLUMN upload_id uuid,
 ADD COLUMN processing_started_at timestamptz,
 ADD UNIQUE (workspace_id,project_id,upload_id);
