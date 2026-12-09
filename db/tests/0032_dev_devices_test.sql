-- Self-check for 0032_dev_devices.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0032_dev_devices_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
CREATE FUNCTION pg_temp.fails(sql text) RETURNS bool LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN false; EXCEPTION WHEN check_violation THEN RETURN true; END $$;
CREATE FUNCTION pg_temp.v(emp uuid) RETURNS bigint LANGUAGE sql AS
  $$ SELECT policy_version FROM employee_monitoring_settings WHERE employee_id = emp $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000032', 'Acme', 'acme32', 'active', 'u32', '\x00', 'notice', 'UTC');
INSERT INTO employees (id, company_id, name, email, departments) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000032e1', 'aaaaaaaa-0000-0000-0000-000000000032', 'Rina', 'rina32@test.example', '{Dev}'),
  ('aaaaaaaa-0000-0000-0000-0000000032e2', 'aaaaaaaa-0000-0000-0000-000000000032', 'Sami', 'sami32@test.example', '{Sales}');

SELECT pg_temp.ok(NOT dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000032e1'), 'no setting anywhere: not allowed');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO removable_storage_departments (company_id, department)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000032', 'Empty')$q$), 'a department row needs one setting');

CREATE TEMP TABLE before AS SELECT pg_temp.v('aaaaaaaa-0000-0000-0000-0000000032e1') AS v;
INSERT INTO removable_storage_departments (company_id, department, allow_dev_devices)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000032', ' dev ', true);
SELECT pg_temp.ok(dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000032e1'), 'the department allows it, any case or spaces');
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000032e1') > (SELECT v FROM before), 'its employees get a new policy version');
SELECT pg_temp.ok(removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000032e1') IS NOT NULL,
                  'a row without block still follows the company for storage');
SELECT pg_temp.ok(NOT dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000032e2'), 'another department is not allowed');

UPDATE employee_monitoring_settings SET allow_dev_devices = false WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000032e1';
SELECT pg_temp.ok(NOT dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000032e1'), 'the employee setting wins over the department');
UPDATE employee_monitoring_settings SET allow_dev_devices = true WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000032e2';
SELECT pg_temp.ok(dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000032e2'), 'one employee allowed alone');

ROLLBACK;
