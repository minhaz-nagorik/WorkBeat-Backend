-- control-usb-devices (owner, 8 Dec 2026; B44-B47): every external USB device an agent sees is one row of
-- usb_connections, and removable storage is blocked per company, department or employee (the most
-- specific wins; the company default is on).
-- Self-check: db/tests/0030_control_usb_devices_test.sql.
BEGIN;

-- ---------------------------------------------------------------- connections
CREATE TABLE usb_connections (
  id              uuid PRIMARY KEY,            -- the agent's connection id: the idempotency key
  company_id      uuid NOT NULL,
  device_id       uuid NOT NULL,               -- the computer
  employee_id     uuid NOT NULL,
  hostname        text NOT NULL,               -- snapshot, as tamper_events
  run_id          uuid NOT NULL,               -- the agent service run that saw it
  bus             text NOT NULL CHECK (bus IN ('usb', 'other')),
  kind            text NOT NULL CHECK (kind IN ('storage', 'phone', 'input', 'hub', 'audio_video', 'network', 'other')),
  vendor_id       int CHECK (vendor_id BETWEEN 0 AND 65535),
  product_id      int CHECK (product_id BETWEEN 0 AND 65535),
  name            text NOT NULL CHECK (length(name) <= 255),
  manufacturer    text CHECK (length(manufacturer) <= 255),
  serial          text CHECK (length(serial) <= 255),
  -- One physical USB device across computers; without a serial it names a model (B45).
  usb_key         text NOT NULL GENERATED ALWAYS AS (CASE WHEN bus = 'other' THEN 'other::' || name
                    ELSE lpad(to_hex(coalesce(vendor_id, 0)), 4, '0') || ':' || lpad(to_hex(coalesce(product_id, 0)), 4, '0') || ':' || coalesce(serial, '') END) STORED,
  connected_at    timestamptz NOT NULL,
  connected_exact bool NOT NULL,               -- false: already connected when the agent service started
  removed_at      timestamptz,                 -- NULL: connected now
  removed_exact   bool,                        -- false: closed by the next run's start, an estimate
  blocked         bool NOT NULL,
  received_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((removed_at IS NULL) = (removed_exact IS NULL)),
  CHECK (removed_at >= connected_at),
  FOREIGN KEY (device_id, company_id) REFERENCES devices (id, company_id) ON DELETE CASCADE,
  -- A deleted employee's connections go with them (delete-employees, 0028).
  CONSTRAINT usb_connections_employee_fkey FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id) ON DELETE CASCADE
);
CREATE INDEX usb_connections_feed ON usb_connections (company_id, connected_at DESC, id DESC);
CREATE INDEX usb_connections_employee ON usb_connections (company_id, employee_id, connected_at DESC);
CREATE INDEX usb_connections_key ON usb_connections (company_id, usb_key, connected_at DESC);
CREATE INDEX usb_connections_open ON usb_connections (device_id) WHERE removed_at IS NULL;

ALTER TABLE usb_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON usb_connections USING (company_id = app_company_id() OR app_scope() = 'system')
  WITH CHECK (company_id = app_company_id() OR app_scope() = 'system');
GRANT SELECT, INSERT, UPDATE, DELETE ON usb_connections TO workbeat_api;

-- ---------------------------------------------------------------- blocking: company
ALTER TABLE companies ADD COLUMN block_removable_storage bool NOT NULL DEFAULT true;

-- 0001's function with block_removable_storage added to the watched columns.
CREATE OR REPLACE FUNCTION companies_policy_bump() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.notice_text, NEW.notice_version, NEW.idle_threshold_seconds, NEW.min_agent_version, NEW.uninstall_token_hash, NEW.block_removable_storage)
     IS DISTINCT FROM (OLD.notice_text, OLD.notice_version, OLD.idle_threshold_seconds, OLD.min_agent_version, OLD.uninstall_token_hash, OLD.block_removable_storage) THEN
    NEW.policy_version := nextval('policy_version_seq');
  END IF;
  RETURN NEW;
END $$;

-- ---------------------------------------------------------------- blocking: department
-- A department is matched ignoring case and surrounding spaces, as department block rules are (0029).
CREATE TABLE removable_storage_departments (
  company_id uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  department text NOT NULL CHECK (btrim(department) <> '' AND length(department) <= 200),
  block      bool NOT NULL
);
CREATE UNIQUE INDEX removable_storage_departments_unique ON removable_storage_departments (company_id, lower(btrim(department)));

ALTER TABLE removable_storage_departments ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON removable_storage_departments USING (company_id = app_company_id() OR app_scope() = 'system')
  WITH CHECK (company_id = app_company_id() OR app_scope() = 'system');
GRANT SELECT, INSERT, UPDATE, DELETE ON removable_storage_departments TO workbeat_api;

-- An override added, changed or removed reaches the employees of that department (B5).
CREATE FUNCTION removable_storage_departments_policy_bump() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE employee_monitoring_settings s SET updated_at = now()
    FROM employees e
   WHERE e.id = s.employee_id AND e.company_id = coalesce(NEW.company_id, OLD.company_id)
     AND lower(btrim(e.department)) IN (lower(btrim(NEW.department)), lower(btrim(OLD.department)));
  RETURN NULL;
END $$;
CREATE TRIGGER removable_storage_departments_policy AFTER INSERT OR UPDATE OR DELETE ON removable_storage_departments
  FOR EACH ROW EXECUTE FUNCTION removable_storage_departments_policy_bump();

-- ---------------------------------------------------------------- blocking: employee
-- NULL = follow the department or the company. settings_policy_bump (0001) raises the version on every update.
ALTER TABLE employee_monitoring_settings ADD COLUMN block_removable_storage bool;

-- What the agent gets: the employee's own choice, else their department's, else the company's (B44).
-- Invoker's rights, so row-level security applies.
CREATE FUNCTION removable_storage_blocked(emp uuid) RETURNS bool LANGUAGE sql STABLE AS $$
  SELECT coalesce(s.block_removable_storage,
                  (SELECT r.block FROM removable_storage_departments r
                    WHERE r.company_id = e.company_id AND lower(btrim(r.department)) = lower(btrim(e.department))),
                  c.block_removable_storage)
    FROM employees e JOIN employee_monitoring_settings s ON s.employee_id = e.id JOIN companies c ON c.id = e.company_id
   WHERE e.id = emp
$$;

-- ---------------------------------------------------------------- maker-checker
-- A member's change of the blocking settings waits for approval (change-approvals). 0025's list plus removable_storage.
ALTER TABLE changes DROP CONSTRAINT changes_resource_check;
ALTER TABLE changes ADD CONSTRAINT changes_resource_check CHECK (resource IN ('employee', 'employee_import', 'monitoring_settings', 'pause',
  'company_pause', 'device', 'alert', 'block_rule', 'sensitive_domain', 'productivity_rule', 'invitation', 'user', 'role', 'company_settings',
  'deployment', 'removable_storage',
  'company', 'license', 'custom_domain', 'password', 'agent_release', 'platform_sensitive_domain', 'staff_invitation', 'staff_user'));
COMMIT;
