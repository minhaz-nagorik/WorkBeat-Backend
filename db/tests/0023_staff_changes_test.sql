-- Self-check for 0023_staff_changes.sql. Runs as workbeat_api in one transaction that is rolled back.
BEGIN;
SET ROLE workbeat_api;

CREATE FUNCTION pg_temp.ok(cond bool, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', what; END IF; RAISE NOTICE 'ok  %', what; END $$;

SET LOCAL app.scope = 'system';
INSERT INTO companies (id, name, slug, uninstall_token_hash, uninstall_token_ciphertext, notice_text) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Acme', 'acme', 'u1', '\x00', 'notice');
INSERT INTO users (id, email, name, role, company_id, password_hash) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'admin@acme.test', 'Admin', 'company_admin', 'aaaaaaaa-0000-0000-0000-000000000001', 'h'),
  ('cccccccc-0000-0000-0000-0000000000c1', 'staff@wb.test', 'Staff', 'super_admin', NULL, 'h');
INSERT INTO changes (company_id, resource, action, summary, method, path, requested_by) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'block_rule', 'create', 'Block website x.com', 'POST', '/v1/block-rules', 'aaaaaaaa-0000-0000-0000-0000000000a1');

-- Staff scope writes and reads only staff changes.
SET LOCAL app.scope = 'staff';
INSERT INTO changes (company_id, resource, action, summary, method, path, requested_by) VALUES
  (NULL, 'company', 'suspend', 'Suspend Acme', 'POST', '/v1/staff/companies/x/suspend', 'cccccccc-0000-0000-0000-0000000000c1');
SELECT pg_temp.ok((SELECT count(*) = 1 AND bool_and(company_id IS NULL) FROM changes), 'staff see only staff changes');

DO $$ BEGIN
  BEGIN
    INSERT INTO changes (company_id, resource, action, summary, method, path, requested_by) VALUES
      ('aaaaaaaa-0000-0000-0000-000000000001', 'company', 'suspend', 'x', 'POST', '/x', 'cccccccc-0000-0000-0000-0000000000c1');
    RAISE EXCEPTION 'FAIL: staff wrote a company change';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN RAISE NOTICE 'ok  staff cannot write a company change';
  END;
END $$;

-- Tenant scope never sees staff changes.
SET LOCAL app.scope = 'tenant';
SET LOCAL app.company_id = 'aaaaaaaa-0000-0000-0000-000000000001';
SELECT pg_temp.ok((SELECT count(*) = 1 AND bool_and(company_id IS NOT NULL) FROM changes), 'a company sees no staff change');
DO $$ BEGIN
  BEGIN
    INSERT INTO changes (company_id, resource, action, summary, method, path, requested_by) VALUES
      (NULL, 'company', 'suspend', 'x', 'POST', '/x', 'aaaaaaaa-0000-0000-0000-0000000000a1');
    RAISE EXCEPTION 'FAIL: a tenant wrote a staff change';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok  a tenant cannot write a staff change';
  END;
END $$;

-- Resource and company must agree.
SET LOCAL app.scope = 'system';
DO $$ BEGIN
  BEGIN
    INSERT INTO changes (company_id, resource, action, summary, method, path, requested_by) VALUES
      (NULL, 'block_rule', 'create', 'x', 'POST', '/x', 'cccccccc-0000-0000-0000-0000000000c1');
    RAISE EXCEPTION 'FAIL: a company resource without a company was accepted';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok  a company resource needs its company';
  END;
END $$;

ROLLBACK;
