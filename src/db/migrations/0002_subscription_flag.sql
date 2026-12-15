-- Older installs mistakenly stored this flag as a timestamp.
DO $$
BEGIN
IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='subscriptions' AND column_name='cancel_at_period_end' AND data_type='timestamp with time zone') THEN
 ALTER TABLE subscriptions ALTER COLUMN cancel_at_period_end TYPE boolean USING (cancel_at_period_end IS NOT NULL);
 ALTER TABLE subscriptions ALTER COLUMN cancel_at_period_end SET DEFAULT false;
END IF;
END $$;
