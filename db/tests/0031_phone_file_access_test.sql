-- Self-check for 0031_phone_file_access.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0031_phone_file_access_test.sql
-- Runs as workbeat_api in one transaction that is rolled back.

BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;
CREATE FUNCTION pg_temp.fails(sql text) RETURNS bool LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RETURN false; EXCEPTION WHEN check_violation THEN RETURN true; END $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, status, uninstall_token_hash, uninstall_token_ciphertext, notice_text, timezone) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000031', 'Acme', 'acme31', 'active', 'u31', '\x00', 'notice', 'UTC');
INSERT INTO licenses (id, company_id, key_hash, key_ciphertext, key_last4, plan, seat_limit, screenshot_tier) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000031c0', 'aaaaaaaa-0000-0000-0000-000000000031', 'k31', '\x00', 'AAAA', 'starter', 5, 'standard');
INSERT INTO employees (id, company_id, name, email) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000031e1', 'aaaaaaaa-0000-0000-0000-000000000031', 'Rina', 'rina31@test.example');
INSERT INTO devices (id, company_id, employee_id, key_hash, hostname, os, os_version, arch, hardware_id, agent_version) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000031d1', 'aaaaaaaa-0000-0000-0000-000000000031', 'aaaaaaaa-0000-0000-0000-0000000031e1', 'h31', 'RINA-MBP', 'macos', '15', 'arm64', 'hw31', '1.0.0');

SELECT pg_temp.ok(NOT pg_temp.fails($q$INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, detail, occurred_at)
  VALUES (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000031', 'aaaaaaaa-0000-0000-0000-0000000031d1', 'RINA-MBP',
          'phone_file_access', '{"name": "Redmi Note 12"}', now())$q$), 'phone_file_access is an alert type');
SELECT pg_temp.ok(pg_temp.fails($q$INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, detail, occurred_at)
  VALUES (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000031', 'aaaaaaaa-0000-0000-0000-0000000031d1', 'RINA-MBP',
          'phone_plugged', '{}', now())$q$), 'an unknown type is still refused');
SELECT pg_temp.ok((SELECT alert_email -> 'types' ? 'phone_file_access' FROM companies WHERE id = 'aaaaaaaa-0000-0000-0000-000000000031'),
                  'new companies are alerted to it');

ROLLBACK;
