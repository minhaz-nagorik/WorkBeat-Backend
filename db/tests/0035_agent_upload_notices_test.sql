-- Self-check for 0035_agent_upload_notices.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0035_agent_upload_notices_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
-- The SQLSTATE a statement fails with, or null when it succeeds.
CREATE FUNCTION pg_temp.err(sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN null; EXCEPTION WHEN others THEN RETURN SQLSTATE; END $$;

SET LOCAL app.scope = 'system';
INSERT INTO agent_upload_notices (platform, version) VALUES ('macos', '99.0.35');
SELECT pg_temp.ok((SELECT notified_at IS NOT NULL FROM agent_upload_notices WHERE platform = 'macos' AND version = '99.0.35'),
  'the API records a notice, stamped now');
SELECT pg_temp.ok(pg_temp.err($q$INSERT INTO agent_upload_notices (platform, version) VALUES ('macos', '99.0.35')$q$) = '23505',
  'one notice per platform and version');
SELECT pg_temp.ok(pg_temp.err($q$INSERT INTO agent_upload_notices (platform, version) VALUES ('windows', '99.0.35')$q$) IS NULL,
  'the same version on the other platform is its own notice');
SELECT pg_temp.ok(pg_temp.err($q$INSERT INTO agent_upload_notices (platform, version) VALUES ('linux', '99.0.35')$q$) = '23514',
  'only macos and windows');
SELECT pg_temp.ok(pg_temp.err($q$UPDATE agent_upload_notices SET notified_at = now()$q$) = '42501',
  'the API cannot change a notice');
SELECT pg_temp.ok(pg_temp.err($q$DELETE FROM agent_upload_notices$q$) = '42501',
  'the API cannot delete a notice, so nothing is emailed twice');
ROLLBACK;
