-- Self-check for 0027_one_agent_per_platform.sql. Run after every migration:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0027_one_agent_per_platform_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'agent_releases'
                  AND column_name IN ('arch', 'withdrawn_at')), 'agent_releases has no arch and no withdrawn_at');

SET LOCAL app.scope = 'system';
INSERT INTO users (id, email, name, role, password_hash) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000270', 's27@workbeat.test', 'Staff', 'super_admin', 'h');
SET LOCAL app.scope = 'staff';
INSERT INTO agent_releases (product, platform, version, min_supported, storage_path, sha256, size_bytes, published_by)
  VALUES ('agent', 'windows', '0.0.2701', '0.0.2701', 'windows/0.0.2701/WorkBeat.msi', 'ab', 1,
          'bbbbbbbb-0000-0000-0000-000000000270');
SELECT pg_temp.ok(true, 'a release is published with no architecture');

DO $$ BEGIN
  INSERT INTO agent_releases (product, platform, version, min_supported, storage_path, sha256, size_bytes, published_by)
    VALUES ('agent', 'windows', '0.0.2701', '0.0.2701', 'windows/0.0.2701/WorkBeat-2.msi', 'cd', 1,
            'bbbbbbbb-0000-0000-0000-000000000270');
  RAISE EXCEPTION 'FAIL: a second release of one platform and version was accepted';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok  one release per platform and version';
END $$;

ROLLBACK;
