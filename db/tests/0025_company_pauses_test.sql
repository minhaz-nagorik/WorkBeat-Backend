-- Self-check for 0025_company_pauses.sql. Run after every migration:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0025_company_pauses_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000230', 'A', 'a-23', 'active', 'u230', '\x00', 'n'),
  ('aaaaaaaa-0000-0000-0000-000000000231', 'B', 'b-23', 'active', 'u231', '\x00', 'n');
INSERT INTO users (id, email, name, role, company_id, password_hash) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000230', 'a23@acme.test', 'Admin', 'company_admin', 'aaaaaaaa-0000-0000-0000-000000000230', 'h');

CREATE TEMP TABLE v AS SELECT policy_version FROM companies WHERE id = 'aaaaaaaa-0000-0000-0000-000000000230';
INSERT INTO company_pauses (id, company_id, starts_at, ends_at, reason, created_by) VALUES
  ('cccccccc-0000-0000-0000-000000000230', 'aaaaaaaa-0000-0000-0000-000000000230', now() + interval '1 day', now() + interval '3 days',
   'public_holiday', 'bbbbbbbb-0000-0000-0000-000000000230');
SELECT pg_temp.ok((SELECT c.policy_version > v.policy_version FROM companies c, v WHERE c.id = 'aaaaaaaa-0000-0000-0000-000000000230'),
                  'a company pause raises the company policy version');

-- An overlapping live company pause is refused; a back-to-back one is not.
DO $$ BEGIN
  INSERT INTO company_pauses (company_id, starts_at, ends_at, reason, created_by) VALUES
    ('aaaaaaaa-0000-0000-0000-000000000230', now() + interval '2 days', now() + interval '4 days', 'other', 'bbbbbbbb-0000-0000-0000-000000000230');
  RAISE EXCEPTION 'FAIL: overlapping company pause accepted';
EXCEPTION WHEN exclusion_violation THEN RAISE NOTICE 'ok  overlapping company pause refused';
END $$;
INSERT INTO company_pauses (company_id, starts_at, ends_at, reason, created_by)
  SELECT company_id, ends_at, ends_at + interval '1 day', 'other', created_by FROM company_pauses WHERE id = 'cccccccc-0000-0000-0000-000000000230';
SELECT pg_temp.ok(true, 'back-to-back company pause accepted');

-- A cancelled pause no longer blocks.
UPDATE company_pauses SET cancelled_at = now() WHERE id = 'cccccccc-0000-0000-0000-000000000230';
INSERT INTO company_pauses (company_id, starts_at, ends_at, reason, created_by) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000230', now() + interval '2 days', now() + interval '2 days 1 hour', 'company_event', 'bbbbbbbb-0000-0000-0000-000000000230');
SELECT pg_temp.ok(true, 'a cancelled company pause does not block');

-- Tenant scope sees only its own company's pauses.
SET LOCAL app.scope = 'tenant';
SET LOCAL app.company_id = 'aaaaaaaa-0000-0000-0000-000000000231';
SELECT pg_temp.ok((SELECT count(*) = 0 FROM company_pauses), 'another company sees none of them');

SELECT pg_temp.ok((SELECT pg_get_constraintdef(oid) LIKE '%company_pause%' FROM pg_constraint WHERE conname = 'changes_resource_check'),
                  'changes accept the company_pause resource');

ROLLBACK;
