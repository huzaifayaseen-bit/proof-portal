-- Staging rows survive project removal until their private objects are cleaned up.
CREATE TABLE public.storage_uploads (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  user_id uuid NOT NULL,
  asset_id uuid,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  sha256 text NOT NULL,
  received_bytes integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  CONSTRAINT storage_uploads_size CHECK (
    size_bytes BETWEEN 1 AND 50000000 AND received_bytes BETWEEN 0 AND size_bytes
  )
);
CREATE INDEX storage_uploads_expires_idx ON public.storage_uploads (expires_at);
CREATE INDEX storage_uploads_workspace_idx ON public.storage_uploads (workspace_id, expires_at);

ALTER TABLE public.storage_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.storage_uploads FROM PUBLIC;
DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.storage_uploads FROM %I', api_role);
    END IF;
  END LOOP;
END
$$;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.storage_uploads TO proof_portal_app;
CREATE POLICY proof_portal_server_access ON public.storage_uploads
  FOR ALL TO proof_portal_app USING (true) WITH CHECK (true);
