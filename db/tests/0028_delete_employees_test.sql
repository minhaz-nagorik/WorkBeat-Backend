-- Self-check for 0028_delete_employees.sql. Run after every migration:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0028_delete_employees_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
CREATE FUNCTION pg_temp.raises(stmt text, msg text, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%' || msg || '%' THEN RAISE NOTICE 'ok  %', what; RETURN; END IF;
    RAISE EXCEPTION 'FAIL: % (got: %)', what, SQLERRM;
  END;
  RAISE EXCEPTION 'FAIL: % (no error)', what;
END $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'A', 'a-28', 'active', 'u280', '\x00', 'n');
INSERT INTO licenses (id, company_id, key_hash, key_ciphertext, key_last4, plan, seat_limit, screenshot_tier) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000002c0', 'aaaaaaaa-0000-0000-0000-000000000280', 'k280', '\x00', 'AAAA', 'starter', 5, 'standard');
INSERT INTO users (id, email, name, role, company_id) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000002a0', 'a28@acme.test', 'Admin', 'company_admin', 'aaaaaaaa-0000-0000-0000-000000000280');
INSERT INTO employees (id, company_id, name, email) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000002e1', 'aaaaaaaa-0000-0000-0000-000000000280', 'Rina', 'rina@test.example'),
  ('aaaaaaaa-0000-0000-0000-0000000002e2', 'aaaaaaaa-0000-0000-0000-000000000280', 'Sami', 'sami@test.example');
INSERT INTO devices (id, company_id, employee_id, key_hash, hostname, os, os_version, arch, hardware_id, agent_version) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002e1', 'dk281', 'h1', 'macos', '15', 'arm64', 'HW281', '1.0.0'),
  ('aaaaaaaa-0000-0000-0000-0000000002d2', 'aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002e2', 'dk282', 'h2', 'macos', '15', 'arm64', 'HW282', '1.0.0');

-- Everything recorded about Rina, one row per table.
INSERT INTO enrollment_tokens (company_id, license_id, token_hash, employee_id, expires_at) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002c0', 't281', 'aaaaaaaa-0000-0000-0000-0000000002e1', now() + interval '1 day');
INSERT INTO monitoring_pauses (company_id, employee_id, starts_at, ends_at, reason, created_by) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002e1', now() + interval '1 day', now() + interval '2 days', 'sick_leave', 'aaaaaaaa-0000-0000-0000-0000000002a0');
INSERT INTO app_sessions (company_id, device_id, employee_id, batch_id, os_user, bundle_id, app_name, process_name, started_at, ended_at, duration_seconds) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-0000000002e1', gen_random_uuid(), 'rina', 'b', 'App', 'p', now() - interval '1 hour', now() - interval '50 minutes', 600);
INSERT INTO url_visits (company_id, device_id, employee_id, batch_id, os_user, browser, url, domain, visited_at, duration_seconds) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-0000000002e1', gen_random_uuid(), 'rina', 'chrome', 'https://a.example/', 'a.example', now() - interval '1 hour', 60);
INSERT INTO activity_buckets (company_id, device_id, employee_id, bucket_start, active_samples, total_samples) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-0000000002e1', date_trunc('hour', now()) - interval '1 hour', 5, 10);
INSERT INTO idle_intervals (company_id, device_id, employee_id, batch_id, os_user, started_at, ended_at) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-0000000002e1', gen_random_uuid(), 'rina', now() - interval '2 hours', now() - interval '110 minutes');
INSERT INTO screenshots (id, company_id, device_id, employee_id, captured_at, storage_path, bytes, thumb_bytes) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000002f1', 'aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-0000000002e1', now(), 'a28/d1/s1.jpg', 10, 5);
INSERT INTO notice_acknowledgements (company_id, device_id, employee_id, notice_version, acknowledged_at) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'aaaaaaaa-0000-0000-0000-0000000002e1', 1, now());
INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, occurred_at) VALUES
  (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'h1', 'offline', now());
INSERT INTO usage_hours (company_id, employee_id, day, hour) VALUES ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002e1', current_date, 9);
INSERT INTO usage_apps (company_id, employee_id, day, app_name, seconds) VALUES ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002e1', current_date, 'App', 600);
INSERT INTO usage_domains (company_id, employee_id, day, domain, seconds) VALUES ('aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002e1', current_date, 'a.example', 60);

SELECT pg_temp.ok((SELECT employee_id FROM tamper_events WHERE device_id = 'aaaaaaaa-0000-0000-0000-0000000002d1') = 'aaaaaaaa-0000-0000-0000-0000000002e1',
                  'a new alert takes its device''s employee');

SELECT pg_temp.raises($$DELETE FROM employees WHERE id = 'aaaaaaaa-0000-0000-0000-0000000002e1'$$,
  'devices_no_employee_released', 'an employee with an unreleased device cannot be deleted');

UPDATE devices SET released_at = now() WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1';
DELETE FROM employees WHERE id = 'aaaaaaaa-0000-0000-0000-0000000002e1';

SELECT pg_temp.ok((SELECT employee_id IS NULL AND released_at IS NOT NULL FROM devices WHERE id = 'aaaaaaaa-0000-0000-0000-0000000002d1'),
                  'the released device stays, without an employee');
SELECT pg_temp.ok((SELECT employee_id IS NULL AND released FROM auth_device('dk281')), 'its key still resolves, released, for DEVICE_RELEASED');
SELECT pg_temp.ok(
  (SELECT count(*) FROM enrollment_tokens WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM employee_monitoring_settings WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM monitoring_pauses WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM app_sessions WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM url_visits WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM activity_buckets WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM idle_intervals WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM screenshots WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM notice_acknowledgements WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM tamper_events WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM usage_hours WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM usage_apps WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1')
  + (SELECT count(*) FROM usage_domains WHERE employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e1') = 0,
  'every row of the deleted employee cascades away');
SELECT pg_temp.ok((SELECT has_thumb FROM storage_deletions WHERE storage_path = 'a28/d1/s1.jpg'), 'the screenshot file is queued for R2, with its thumbnail');

INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, occurred_at) VALUES
  (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d1', 'h1', 'offline', now());
SELECT pg_temp.ok((SELECT count(*) = 0 FROM tamper_events WHERE device_id = 'aaaaaaaa-0000-0000-0000-0000000002d1'), 'an alert about a deleted employee''s device is dropped');
SELECT pg_temp.raises($$UPDATE devices SET employee_id = 'aaaaaaaa-0000-0000-0000-0000000002e2' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000002d1'$$,
  'DEVICE_EMPLOYEE_FIXED', 'the device still never moves to another employee');

-- The retention job removes files itself and queues none.
INSERT INTO screenshots (id, company_id, device_id, employee_id, captured_at, storage_path, bytes) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000002f2', 'aaaaaaaa-0000-0000-0000-000000000280', 'aaaaaaaa-0000-0000-0000-0000000002d2', 'aaaaaaaa-0000-0000-0000-0000000002e2', now(), 'a28/d2/s2.jpg', 10);
SET LOCAL app.files_removed = 'on';
DELETE FROM screenshots WHERE id = 'aaaaaaaa-0000-0000-0000-0000000002f2';
SET LOCAL app.files_removed = 'off';
SELECT pg_temp.ok((SELECT count(*) = 0 FROM storage_deletions WHERE storage_path = 'a28/d2/s2.jpg'), 'app.files_removed skips the queue');

SELECT pg_temp.raises($$INSERT INTO employees (company_id, name) VALUES ('aaaaaaaa-0000-0000-0000-000000000280', 'No Email')$$,
  'email', 'an employee needs an email');
SELECT pg_temp.raises($$INSERT INTO employees (company_id, name, email) VALUES ('aaaaaaaa-0000-0000-0000-000000000280', 'Twin', 'SAMI@test.example')$$,
  'employees_email', 'emails stay unique per company');
INSERT INTO employees (company_id, name, email) VALUES ('aaaaaaaa-0000-0000-0000-000000000280', 'Rina again', 'rina@test.example');
SELECT pg_temp.ok(true, 'a deleted employee''s email is free');

SELECT pg_temp.ok((SELECT count(*) = 0 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'archived_at'), 'archived_at is gone');

-- Tenant scope sees only its own queued files.
SET LOCAL app.scope = 'tenant';
SET LOCAL app.company_id = 'aaaaaaaa-0000-0000-0000-000000000999';
SELECT pg_temp.ok((SELECT count(*) = 0 FROM storage_deletions), 'another company sees none of the queued files');

ROLLBACK;
