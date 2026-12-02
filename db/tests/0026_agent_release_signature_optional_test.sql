-- Self-check for 0026_agent_release_signature_optional.sql. Run after every migration:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0026_agent_release_signature_optional_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SET LOCAL app.scope = 'system';
INSERT INTO users (id, email, name, role, password_hash) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000260', 's26@workbeat.test', 'Staff', 'super_admin', 'h');
SET LOCAL app.scope = 'staff';
INSERT INTO agent_releases (product, platform, arch, version, min_supported, storage_path, sha256, size_bytes, published_by)
  VALUES ('agent', 'macos', 'universal', '0.0.2601', '0.0.2601', 'macos/universal/0.0.2601/WorkBeat.pkg', 'ab', 1,
          'bbbbbbbb-0000-0000-0000-000000000260');
SELECT pg_temp.ok((SELECT signature IS NULL FROM agent_releases WHERE version = '0.0.2601'),
                  'a macOS release is published without a signature');

DO $$ BEGIN
  INSERT INTO agent_releases (product, platform, arch, version, min_supported, storage_path, sha256, size_bytes, published_by, signature)
    VALUES ('agent', 'macos', 'universal', '0.0.2602', '0.0.2602', 'macos/universal/0.0.2602/WorkBeat.pkg', 'ab', 1,
            'bbbbbbbb-0000-0000-0000-000000000260', '');
  RAISE EXCEPTION 'FAIL: empty signature accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok  an empty signature is still refused';
END $$;

ROLLBACK;
