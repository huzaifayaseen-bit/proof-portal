-- Proof Portal's tables are private to its server-side PostgreSQL client.
ALTER FUNCTION public.default_watermark() SET search_path = pg_catalog;
REVOKE EXECUTE ON FUNCTION public.default_watermark() FROM PUBLIC;

DO $$
DECLARE
  table_name text;
  api_role text;
  api_roles text[] := ARRAY(
    SELECT rolname::text FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'service_role')
  );
BEGIN
  FOREACH api_role IN ARRAY api_roles LOOP
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
    EXECUTE format('REVOKE ALL ON FUNCTION public.default_watermark() FROM %I', api_role);
  END LOOP;

  FOREACH table_name IN ARRAY ARRAY[
    'users', 'workspaces', 'auth_sessions', 'password_reset_tokens',
    'workspace_members', 'workspace_invites', 'subscriptions', 'billing_webhook_events',
    'projects', 'assets', 'asset_versions', 'review_links', 'revision_rounds',
    'annotations', 'annotation_replies', 'notification_events', 'project_events',
    'watermark_presets', 'approval_certificates', 'workspace_webhooks', 'schema_migrations'
  ] LOOP
    IF to_regclass(format('public.%I', table_name)) IS NULL AND table_name = 'schema_migrations' THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', table_name);
    FOREACH api_role IN ARRAY api_roles LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, api_role);
    END LOOP;
  END LOOP;
END
$$;
