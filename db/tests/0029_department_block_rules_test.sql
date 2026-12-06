-- Self-check for 0029_department_block_rules.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0029_department_block_rules_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
CREATE FUNCTION pg_temp.fails(sql text) RETURNS bool LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN false; EXCEPTION WHEN unique_violation OR check_violation THEN RETURN true; END $$;

SELECT pg_temp.ok(EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'block_rules' AND column_name = 'department'),
                  'block_rules has department');

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000029', 'Acme', 'acme29', 'active', 'u29', '\x00', 'notice', 'UTC');
INSERT INTO licenses (id, company_id, key_hash, key_ciphertext, key_last4, plan, seat_limit, screenshot_tier) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000029c0', 'aaaaaaaa-0000-0000-0000-000000000029', 'k29', '\x00', 'AAAA', 'starter', 5, 'standard');
INSERT INTO employees (id, company_id, name, email, department) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000029e1', 'aaaaaaaa-0000-0000-0000-000000000029', 'Rina', 'rina29@test.example', 'Engineering');

INSERT INTO block_rules (company_id, type, pattern, department) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'facebook.com', 'Sales'),
  ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'facebook.com', 'Support'),
  ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'bet365.com', NULL);
SELECT pg_temp.ok(true, 'one site can be blocked for two departments');

SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO block_rules (company_id, type, pattern, department)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'facebook.com', ' sales ')$q$),
                  'a department duplicate in another case is refused');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO block_rules (company_id, type, pattern)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'Facebook.com')$q$),
                  'a company rule for a site blocked for departments is refused');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO block_rules (company_id, type, pattern, department)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'bet365.com', 'Sales')$q$),
                  'a department rule for a site the company blocks is refused');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE block_rules SET department = NULL WHERE department = 'Sales'$q$),
                  'an update that mixes scopes is refused');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO block_rules (company_id, type, pattern, department)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000029', 'domain', 'x.com', '  ')$q$),
                  'a blank department is refused');
INSERT INTO block_rules (company_id, type, pattern, department) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000029', 'url', 'bet365.com', 'Sales');
SELECT pg_temp.ok(true, 'the scope is per type: a url rule may name a department');

-- A department change raises the employee's settings version.
SELECT set_config('t29.v', policy_version::text, true) FROM employee_monitoring_settings WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000029e1';
UPDATE employees SET department = ' engineering ' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000029e1';
SELECT pg_temp.ok((SELECT policy_version FROM employee_monitoring_settings WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000029e1') = current_setting('t29.v')::bigint,
                  'a change only in case and spaces leaves the version');
UPDATE employees SET department = 'Sales' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000029e1';
SELECT pg_temp.ok((SELECT policy_version FROM employee_monitoring_settings WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000029e1') > current_setting('t29.v')::bigint,
                  'moving to Sales raises the version');

ROLLBACK;
