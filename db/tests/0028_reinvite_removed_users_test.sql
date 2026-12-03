-- Self-check for 0028_reinvite_removed_users.sql. Run after every migration:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0028_reinvite_removed_users_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'A', 'a-28', 'active', 'u280', '\x00', 'n');
INSERT INTO users (id, email, name, role, company_id, password_hash, disabled_at) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000280', 'gone28@acme.test', 'Gone', 'company_admin', 'aaaaaaaa-0000-0000-0000-000000000280', 'h', now());

SELECT pg_temp.ok(NOT email_has_user('gone28@acme.test'), 'a removed user does not hold the email');
INSERT INTO users (email, name, role, company_id, password_hash) VALUES
  ('gone28@acme.test', 'Back', 'company_admin', 'aaaaaaaa-0000-0000-0000-000000000280', 'h');
SELECT pg_temp.ok(email_has_user('gone28@acme.test'), 'the email can be used again and is then taken');

DO $$ BEGIN
  INSERT INTO users (email, name, role, company_id, password_hash) VALUES
    ('gone28@acme.test', 'Twice', 'company_admin', 'aaaaaaaa-0000-0000-0000-000000000280', 'h');
  RAISE EXCEPTION 'FAIL: two active users with one email';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok  two active users with one email refused';
END $$;

ROLLBACK;
