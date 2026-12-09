-- Self-check for 0030_control_usb_devices.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0030_control_usb_devices_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
CREATE FUNCTION pg_temp.fails(sql text) RETURNS bool LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN false; EXCEPTION WHEN unique_violation OR check_violation THEN RETURN true; END $$;
CREATE FUNCTION pg_temp.v(emp uuid) RETURNS bigint LANGUAGE sql AS
  $$ SELECT policy_version FROM employee_monitoring_settings WHERE employee_id = emp $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000030', 'Acme', 'acme30', 'active', 'u30', '\x00', 'notice', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-000000000030', 'Other', 'other30', 'active', 'v30', '\x00', 'notice', 'UTC');
INSERT INTO licenses (id, company_id, key_hash, key_ciphertext, key_last4, plan, seat_limit, screenshot_tier) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000030c0', 'aaaaaaaa-0000-0000-0000-000000000030', 'k30', '\x00', 'AAAA', 'starter', 5, 'standard'),
  ('bbbbbbbb-0000-0000-0000-0000000030c0', 'bbbbbbbb-0000-0000-0000-000000000030', 'l30', '\x00', 'BBBB', 'starter', 5, 'standard');
INSERT INTO employees (id, company_id, name, email, departments) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000030e1', 'aaaaaaaa-0000-0000-0000-000000000030', 'Rina', 'rina30@test.example', '{Design}'),
  ('aaaaaaaa-0000-0000-0000-0000000030e2', 'aaaaaaaa-0000-0000-0000-000000000030', 'Sami', 'sami30@test.example', '{Sales}'),
  ('bbbbbbbb-0000-0000-0000-0000000030e1', 'bbbbbbbb-0000-0000-0000-000000000030', 'Omar', 'omar30@test.example', '{Design}');
INSERT INTO devices (id, company_id, employee_id, key_hash, hostname, os, os_version, arch, hardware_id, agent_version) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000030d1', 'aaaaaaaa-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-0000000030e1', 'h30a', 'RINA-MBP', 'macos', '15', 'arm64', 'hw30a', '1.0.0'),
  ('bbbbbbbb-0000-0000-0000-0000000030d1', 'bbbbbbbb-0000-0000-0000-000000000030', 'bbbbbbbb-0000-0000-0000-0000000030e1', 'h30b', 'OMAR-PC', 'windows', '11', 'x64', 'hw30b', '1.0.0');

-- ---------------------------------------------------------------- blocking
SELECT pg_temp.ok((SELECT block_removable_storage FROM companies WHERE id = 'aaaaaaaa-0000-0000-0000-000000000030'), 'company default is on');
SELECT pg_temp.ok(removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000030e1'), 'an employee with no override follows the company');

SELECT set_config('t30.c', policy_version::text, true) FROM companies WHERE id = 'aaaaaaaa-0000-0000-0000-000000000030';
UPDATE companies SET block_removable_storage = false WHERE id = 'aaaaaaaa-0000-0000-0000-000000000030';
SELECT pg_temp.ok((SELECT policy_version FROM companies WHERE id = 'aaaaaaaa-0000-0000-0000-000000000030') > current_setting('t30.c')::bigint,
                  'the company switch raises the company policy version');
SELECT pg_temp.ok(NOT removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000030e1'), 'company off: not blocked');

SELECT set_config('t30.e1', pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e1')::text, true),
       set_config('t30.e2', pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e2')::text, true);
INSERT INTO removable_storage_departments (company_id, department, block) VALUES ('aaaaaaaa-0000-0000-0000-000000000030', ' design ', true);
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e1') > current_setting('t30.e1')::bigint,
                  'a department override raises that department''s employees'' version, ignoring case and spaces');
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e2') = current_setting('t30.e2')::bigint,
                  'another department''s employees keep their version');
SELECT pg_temp.ok(removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000030e1'), 'the department wins over the company');
SELECT pg_temp.ok(NOT removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000030e2'), 'no department override: the company');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO removable_storage_departments (company_id, department, block)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000030', 'DESIGN', false)$q$), 'one override per department, ignoring case');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO removable_storage_departments (company_id, department, block)
                    VALUES ('aaaaaaaa-0000-0000-0000-000000000030', '  ', false)$q$), 'a blank department is refused');

SELECT set_config('t30.e1', pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e1')::text, true);
UPDATE employee_monitoring_settings SET block_removable_storage = false WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000030e1';
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e1') > current_setting('t30.e1')::bigint, 'an employee override raises their version');
SELECT pg_temp.ok(NOT removable_storage_blocked('aaaaaaaa-0000-0000-0000-0000000030e1'), 'the employee wins over the department');

SELECT set_config('t30.e1', pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e1')::text, true);
DELETE FROM removable_storage_departments WHERE company_id = 'aaaaaaaa-0000-0000-0000-000000000030';
SELECT pg_temp.ok(pg_temp.v('aaaaaaaa-0000-0000-0000-0000000030e1') > current_setting('t30.e1')::bigint, 'removing an override raises the version');

-- ---------------------------------------------------------------- connections
INSERT INTO usb_connections (id, company_id, device_id, employee_id, hostname, run_id, bus, kind, vendor_id, product_id, name, manufacturer, serial,
                             connected_at, connected_exact, blocked) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000030a1', 'aaaaaaaa-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-0000000030d1', 'aaaaaaaa-0000-0000-0000-0000000030e1',
   'RINA-MBP', 'aaaaaaaa-0000-0000-0000-0000000030f1', 'usb', 'storage', 1921, 21889, 'Ultra Fit', 'SanDisk', '4C53', now() - interval '1 hour', true, true),
  ('aaaaaaaa-0000-0000-0000-0000000030a2', 'aaaaaaaa-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-0000000030d1', 'aaaaaaaa-0000-0000-0000-0000000030e1',
   'RINA-MBP', 'aaaaaaaa-0000-0000-0000-0000000030f1', 'usb', 'input', 1133, 49271, 'Mouse', NULL, NULL, now(), false, false),
  ('aaaaaaaa-0000-0000-0000-0000000030a3', 'aaaaaaaa-0000-0000-0000-000000000030', 'aaaaaaaa-0000-0000-0000-0000000030d1', 'aaaaaaaa-0000-0000-0000-0000000030e1',
   'RINA-MBP', 'aaaaaaaa-0000-0000-0000-0000000030f1', 'other', 'storage', NULL, NULL, 'T7 Shield', NULL, NULL, now(), true, false),
  ('bbbbbbbb-0000-0000-0000-0000000030a1', 'bbbbbbbb-0000-0000-0000-000000000030', 'bbbbbbbb-0000-0000-0000-0000000030d1', 'bbbbbbbb-0000-0000-0000-0000000030e1',
   'OMAR-PC', 'bbbbbbbb-0000-0000-0000-0000000030f1', 'usb', 'storage', 1921, 21889, 'Ultra Fit', 'SanDisk', 'X', now(), true, true);
SELECT pg_temp.ok((SELECT usb_key FROM usb_connections WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030a1') = '0781:5581:4C53', 'usb_key: hex vendor, hex product, serial');
SELECT pg_temp.ok((SELECT usb_key FROM usb_connections WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030a2') = '046d:c077:', 'usb_key without a serial names the model');
SELECT pg_temp.ok((SELECT usb_key FROM usb_connections WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030a3') = 'other::T7 Shield', 'usb_key off USB: other:: plus the name');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE usb_connections SET removed_at = connected_at - interval '1 s', removed_exact = true
                    WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030a1'$q$), 'a removal before the connection is refused');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE usb_connections SET removed_at = now() WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030a1'$q$),
                  'a removal without removed_exact is refused');
SELECT pg_temp.ok(pg_temp.fails($q$UPDATE usb_connections SET kind = 'printer' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030a1'$q$), 'an unknown kind is refused');

SET LOCAL app.scope = 'tenant';
SET LOCAL app.company_id = 'aaaaaaaa-0000-0000-0000-000000000030';
SELECT pg_temp.ok((SELECT count(*) FROM usb_connections) = 3, 'a company sees only its own connections');
SELECT pg_temp.ok((SELECT count(*) FROM removable_storage_departments WHERE company_id <> app_company_id()) = 0, 'and only its own overrides');
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM usb_connections WHERE id = 'bbbbbbbb-0000-0000-0000-0000000030a1'), 'another company''s connection is hidden');

SELECT pg_temp.ok((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'changes_resource_check') LIKE '%removable_storage%'
                  AND (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'changes_resource_check') LIKE '%staff_user%',
                  'changes accepts removable_storage and keeps the staff resources');

-- A deleted employee takes their connections (delete-employees).
SET LOCAL app.scope = 'system';
UPDATE devices SET released_at = now() WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030d1';
DELETE FROM employees WHERE id = 'aaaaaaaa-0000-0000-0000-0000000030e1';
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM usb_connections WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000030e1'),
                  'deleting the employee deletes their connections');

ROLLBACK;
