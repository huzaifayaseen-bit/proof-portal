-- Provision the login password separately from migration history.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'proof_portal_app') THEN
    CREATE ROLE proof_portal_app NOLOGIN NOINHERIT;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO proof_portal_app;
GRANT SELECT, INSERT ON
  public.users, public.workspaces, public.auth_sessions, public.password_reset_tokens,
  public.workspace_members, public.workspace_invites, public.subscriptions,
  public.billing_webhook_events, public.projects, public.assets, public.asset_versions,
  public.review_links, public.revision_rounds, public.annotations, public.annotation_replies,
  public.notification_events, public.project_events, public.watermark_presets,
  public.approval_certificates, public.workspace_webhooks
TO proof_portal_app;

GRANT UPDATE ON
  public.users, public.workspaces, public.auth_sessions, public.password_reset_tokens,
  public.workspace_members, public.workspace_invites, public.subscriptions,
  public.billing_webhook_events, public.projects, public.assets, public.asset_versions,
  public.review_links, public.annotations, public.notification_events,
  public.watermark_presets, public.workspace_webhooks
TO proof_portal_app;

GRANT DELETE ON
  public.auth_sessions, public.password_reset_tokens, public.workspace_members,
  public.assets, public.asset_versions, public.workspace_webhooks
TO proof_portal_app;

-- The application verifies its own sessions and scopes queries to workspaces.
-- The login's table grants above still control which SQL operations it can run.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'workspaces', 'auth_sessions', 'password_reset_tokens',
    'workspace_members', 'workspace_invites', 'subscriptions', 'billing_webhook_events',
    'projects', 'assets', 'asset_versions', 'review_links', 'revision_rounds',
    'annotations', 'annotation_replies', 'notification_events', 'project_events',
    'watermark_presets', 'approval_certificates', 'workspace_webhooks'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY proof_portal_server_access ON public.%I FOR ALL TO proof_portal_app USING (true) WITH CHECK (true)',
      table_name
    );
  END LOOP;
END
$$;
