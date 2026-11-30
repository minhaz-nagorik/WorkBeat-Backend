-- Staff maker-checker (staff-approvals): a super_admin's write waits for a second super_admin.
-- Staff changes live in `changes` with company_id NULL and are visible only in staff scope;
-- company changes stay invisible there.
-- Self-check: db/tests/0023_staff_changes_test.sql.
BEGIN;
ALTER TABLE changes ALTER COLUMN company_id DROP NOT NULL;

ALTER TABLE changes DROP CONSTRAINT changes_resource_check;
ALTER TABLE changes DROP CONSTRAINT changes_action_check;
ALTER TABLE changes ADD CONSTRAINT changes_resource_check CHECK (resource IN ('employee', 'employee_import', 'monitoring_settings', 'pause',
  'device', 'alert', 'block_rule', 'sensitive_domain', 'productivity_rule', 'invitation', 'user', 'role', 'company_settings', 'deployment',
  'company', 'license', 'custom_domain', 'password', 'agent_release', 'platform_sensitive_domain', 'staff_invitation', 'staff_user'));
ALTER TABLE changes ADD CONSTRAINT changes_action_check CHECK (action IN ('create', 'update', 'delete', 'release', 'deactivate', 'resolve',
  'cancel', 'import', 'restore', 'resend', 'suspend', 'reissue', 'reset', 'review', 'withdraw'));
-- A staff resource never belongs to a company, a company resource always does.
ALTER TABLE changes ADD CONSTRAINT changes_staff_resource CHECK ((company_id IS NULL) = (resource IN ('company', 'license', 'custom_domain',
  'password', 'agent_release', 'platform_sensitive_domain', 'staff_invitation', 'staff_user')));

DROP POLICY tenant ON changes;
CREATE POLICY tenant ON changes
  USING (company_id = app_company_id() OR (company_id IS NULL AND app_scope() = 'staff') OR app_scope() = 'system')
  WITH CHECK (company_id = app_company_id() OR (company_id IS NULL AND app_scope() = 'staff') OR app_scope() = 'system');

CREATE INDEX changes_staff ON changes (requested_at DESC) WHERE company_id IS NULL;
COMMIT;
