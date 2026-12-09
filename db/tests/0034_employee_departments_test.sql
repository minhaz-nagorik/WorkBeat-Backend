-- Self-check for 0034_employee_departments.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0034_employee_departments_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
CREATE FUNCTION pg_temp.fails(sql text) RETURNS bool LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN false; EXCEPTION WHEN check_violation THEN RETURN true; END $$;
CREATE FUNCTION pg_temp.v(emp uuid) RETURNS bigint LANGUAGE sql AS
  $$ SELECT policy_version FROM employee_monitoring_settings WHERE employee_id = emp $$;

SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'department'),
                  'employees.department is gone');
SELECT pg_temp.ok(dept_keys('{" Sales ",sales,Design,""}') = '{design,sales}', 'dept_keys: trimmed, lower case, distinct, sorted');

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000034', 'Acme', 'acme34', 'active', 'u34', '\x00', 'notice', 'UTC');
INSERT INTO employees (id, company_id, name, email, departments) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000034e1', 'aaaaaaaa-0000-0000-0000-000000000034', 'Sara', 'sara34@test.example', '{Sales,Dev}'),
  ('aaaaaaaa-0000-0000-0000-0000000034e2', 'aaaaaaaa-0000-0000-0000-000000000034', 'Nila', 'nila34@test.example', DEFAULT);
SELECT pg_temp.ok((SELECT departments FROM employees WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e2') = '{}', 'no department = empty list');

SELECT pg_temp.ok(pg_temp.fails($q$UPDATE employees SET departments = '{Sales,sales}' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e2'$q$),
                  'a department repeated in another case is refused');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE employees SET departments = '{" Sales"}' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e2'$q$),
                  'an untrimmed name is refused');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE employees SET departments = '{""}' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e2'$q$),
                  'a blank name is refused');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE employees SET departments = ARRAY[NULL::text] WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e2'$q$),
                  'a null name is refused');

-- Dev devices: an allowing department wins; storage: an allowing department wins.
INSERT INTO removable_storage_departments (company_id, department, allow_dev_devices) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000034', 'sales', false), ('aaaaaaaa-0000-0000-0000-000000000034', ' DEV ', true);
SELECT pg_temp.ok(dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000034e1'), 'one allowing department of two allows dev devices');
SELECT pg_temp.ok(NOT dev_devices_allowed('aaaaaaaa-0000-0000-0000-0000000034e2'), 'no department: not allowed');
UPDATE removable_storage_departments SET block = true WHERE department = 'sales';
UPDATE removable_storage_departments SET block = false WHERE department = ' DEV ';
SELECT pg_temp.ok(NOT removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000034e1'), 'storage: an allowing department wins');

-- Policy version follows a real change of departments only.
CREATE TEMP TABLE before AS SELECT pg_temp.v('aaaaaaaa-0000-0000-0000-0000000034e1') AS v;
UPDATE employees SET departments = '{dev,SALES}' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e1';
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000034e1') = (SELECT v FROM before), 'reorder or case only: same version');
UPDATE employees SET departments = '{Dev}' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000034e1';
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000034e1') > (SELECT v FROM before), 'leaving a department raises the version');
UPDATE before SET v = pg_temp.v('aaaaaaaa-0000-0000-0000-0000000034e1');
UPDATE removable_storage_departments SET allow_dev_devices = false WHERE department = ' DEV ';
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000034e1') > (SELECT v FROM before), 'a department setting reaches a member of several');

ROLLBACK;
