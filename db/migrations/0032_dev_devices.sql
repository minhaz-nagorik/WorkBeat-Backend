-- B49: "can use dev devices" per department or employee (control-usb-devices). It only decides whether the Mac
-- agent blocks iPhone Finder file sharing (by removing iPhone trust, which would break Xcode). Default no.
-- A department row now carries either setting or both; the 0030 trigger already re-sends its employees' policy.
BEGIN;
ALTER TABLE removable_storage_departments ALTER COLUMN block DROP NOT NULL,
  ADD COLUMN allow_dev_devices bool,
  ADD CONSTRAINT removable_storage_departments_some_check CHECK (block IS NOT NULL OR allow_dev_devices IS NOT NULL);

-- NULL = follow the department. settings_policy_bump (0001) raises the version on every update.
ALTER TABLE employee_monitoring_settings ADD COLUMN allow_dev_devices bool;

-- The employee's own choice, else their department's, else no. An employee has one department today; if a
-- person ever has several, an allowing one wins (owner, 8 Dec 2026). Invoker's rights, so row-level security applies.
CREATE FUNCTION dev_devices_allowed(emp uuid) RETURNS bool LANGUAGE sql STABLE AS $$
  SELECT coalesce(s.allow_dev_devices,
                  (SELECT bool_or(r.allow_dev_devices) FROM removable_storage_departments r
                    WHERE r.company_id = e.company_id AND lower(btrim(r.department)) = lower(btrim(e.department))),
                  false)
    FROM employees e JOIN employee_monitoring_settings s ON s.employee_id = e.id
   WHERE e.id = emp
$$;
COMMIT;
