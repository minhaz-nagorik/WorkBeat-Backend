-- B38: a monitoring pause for every device of a company (company-pauses). The agents receive it in the
-- same monitoring_pauses[] and monitoring_pause as an employee's pause, so its id is a pause_id too.
-- Company pauses never overlap each other; one may overlap an employee's pause (the agents and the
-- heartbeat take the pause in force that ends last, D31).
BEGIN;
CREATE TABLE company_pauses (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),   -- the agents' pause_id
  company_id   uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  starts_at    timestamptz NOT NULL,
  ends_at      timestamptz NOT NULL,
  reason       text NOT NULL CHECK (reason IN ('public_holiday', 'company_event', 'office_closure', 'other')),
  note         text,
  created_by   uuid NOT NULL REFERENCES users,
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES users,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CONSTRAINT company_pauses_no_overlap
    EXCLUDE USING gist (company_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (cancelled_at IS NULL)
);
CREATE INDEX company_pauses_company ON company_pauses (company_id, ends_at) WHERE cancelled_at IS NULL;

ALTER TABLE company_pauses ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON company_pauses USING (company_id = app_company_id() OR app_scope() = 'system')
  WITH CHECK (company_id = app_company_id() OR app_scope() = 'system');
GRANT SELECT, INSERT, UPDATE ON company_pauses TO workbeat_api;

-- Every device of the company has it in its policy: raise the company's policy_version, like block rules.
CREATE TRIGGER company_pauses_policy AFTER INSERT OR UPDATE OR DELETE ON company_pauses
  FOR EACH ROW EXECUTE FUNCTION rules_policy_bump();

-- A member's company pause waits for approval like any other write (change-approvals).
ALTER TABLE changes DROP CONSTRAINT changes_resource_check;
-- Keeps the staff resources of 0023_staff_changes.sql (numbered 0025 so it runs after it).
ALTER TABLE changes ADD CONSTRAINT changes_resource_check CHECK (resource IN ('employee', 'employee_import', 'monitoring_settings', 'pause',
  'company_pause', 'device', 'alert', 'block_rule', 'sensitive_domain', 'productivity_rule', 'invitation', 'user', 'role', 'company_settings',
  'deployment', 'company', 'license', 'custom_domain', 'password', 'agent_release', 'platform_sensitive_domain', 'staff_invitation', 'staff_user'));
COMMIT;
