-- Self-check for 0022_input_origin.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0022_input_origin_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SELECT pg_temp.ok((SELECT count(*) = 4 FROM information_schema.columns WHERE table_name = 'activity_buckets'
                     AND column_name IN ('measured_samples', 'synthetic_samples', 'unattributed_samples', 'synthetic_sources')),
                  'activity_buckets has the four input-origin columns');
SELECT pg_temp.ok(EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'activity_buckets_input_origin_check'
                             AND pg_get_constraintdef(oid) ~ 'measured_samples <= active_samples'),
                  'input origin counts are bounded by active_samples');
SELECT pg_temp.ok(EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tamper_events_event_type_check'
                             AND pg_get_constraintdef(oid) ~ 'synthetic_input'),
                  'synthetic_input is a tamper event type');

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000022', 'Acme', 'acme22', 'active', 'u1', '\x00', 'notice', 'UTC');
SELECT pg_temp.ok((SELECT alert_email -> 'types' ? 'synthetic_input' FROM companies
                    WHERE id = 'aaaaaaaa-0000-0000-0000-000000000022'), 'new companies are alerted to synthetic_input');
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM companies WHERE NOT (alert_email -> 'types') ? 'synthetic_input'),
                  'every company is alerted to synthetic_input');

ROLLBACK;
