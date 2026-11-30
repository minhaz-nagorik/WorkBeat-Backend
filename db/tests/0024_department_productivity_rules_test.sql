-- Self-check for 0024_department_productivity_rules.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0024_department_productivity_rules_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SELECT pg_temp.ok(EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'productivity_rules' AND column_name = 'department'),
                  'productivity_rules has department');

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000024', 'Acme', 'acme24', 'active', 'u1', '\x00', 'notice', 'UTC');
INSERT INTO productivity_rules (company_id, match_type, pattern, category, department) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000024', 'domain', 'youtube.com', 'unproductive', NULL),
  ('aaaaaaaa-0000-0000-0000-000000000024', 'domain', 'youtube.com', 'productive', 'Marketing');
SELECT pg_temp.ok(true, 'one site can have a company rule and a department rule');

CREATE FUNCTION pg_temp.fails(sql text) RETURNS bool LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN false; EXCEPTION WHEN unique_violation OR check_violation THEN RETURN true; END $$;
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO productivity_rules (company_id, match_type, pattern, category, department)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000024', 'domain', 'YouTube.com', 'neutral', ' marketing ')$q$),
                  'a department duplicate in another case is refused');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO productivity_rules (company_id, match_type, pattern, category)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000024', 'domain', 'youtube.com', 'neutral')$q$),
                  'a second company rule is refused');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO productivity_rules (company_id, match_type, pattern, category, department)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000024', 'domain', 'x.com', 'neutral', '  ')$q$),
                  'a blank department is refused');

ROLLBACK;
