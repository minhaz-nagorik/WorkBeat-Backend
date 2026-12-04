-- delete-employees (product owner 5 Dec 2026): an employee is deleted, not archived. Deleting the employee row
-- removes everything of theirs through ON DELETE CASCADE; the API never deletes their rows one table at a time.
--   * Devices stay, released, with no employee (ON DELETE SET NULL), so their agents get the normal
--     401 DEVICE_RELEASED (D38, D45) instead of DEVICE_REVOKED.
--   * Screenshot files live in R2: a deleted screenshot row queues its file in storage_deletions, and
--     /cron/cleanup removes queued files.
--   * Employees archived before this migration are deleted here, through the same cascade.
BEGIN;

-- ---------------------------------------------------------------- screenshot files to remove from R2
CREATE TABLE storage_deletions (
  storage_path text PRIMARY KEY,
  company_id   uuid NOT NULL,
  has_thumb    bool NOT NULL,
  queued_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE storage_deletions ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON storage_deletions USING (company_id = app_company_id() OR app_scope() = 'system')
  WITH CHECK (company_id = app_company_id() OR app_scope() = 'system');
GRANT SELECT, INSERT, DELETE ON storage_deletions TO workbeat_api;

-- The retention job removes the files itself before it deletes rows, and says so with app.files_removed.
CREATE FUNCTION screenshots_queue_file() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(current_setting('app.files_removed', true), '') <> 'on' THEN
    INSERT INTO storage_deletions (storage_path, company_id, has_thumb)
    VALUES (OLD.storage_path, OLD.company_id, OLD.thumb_bytes IS NOT NULL) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER screenshots_queue_file AFTER DELETE ON screenshots FOR EACH ROW EXECUTE FUNCTION screenshots_queue_file();

-- ---------------------------------------------------------------- devices outlive their employee, released
ALTER TABLE devices ALTER COLUMN employee_id DROP NOT NULL;
ALTER TABLE devices DROP CONSTRAINT devices_employee_id_company_id_fkey;
ALTER TABLE devices ADD CONSTRAINT devices_employee_id_company_id_fkey
  FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id) ON DELETE SET NULL (employee_id);
ALTER TABLE devices ADD CONSTRAINT devices_no_employee_released CHECK (employee_id IS NOT NULL OR released_at IS NOT NULL);

-- A device still never moves to another employee (D48); losing its deleted employee is allowed.
CREATE OR REPLACE FUNCTION devices_employee_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.employee_id IS DISTINCT FROM OLD.employee_id AND NEW.employee_id IS NOT NULL THEN
    RAISE EXCEPTION 'DEVICE_EMPLOYEE_FIXED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

ALTER TABLE enrollment_tokens DROP CONSTRAINT enrollment_tokens_employee_id_company_id_fkey;
ALTER TABLE enrollment_tokens ADD CONSTRAINT enrollment_tokens_employee_id_company_id_fkey
  FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id) ON DELETE CASCADE;

-- ---------------------------------------------------------------- alerts belong to the employee too
ALTER TABLE tamper_events ADD COLUMN employee_id uuid;
UPDATE tamper_events t SET employee_id = d.employee_id FROM devices d WHERE d.id = t.device_id;
DELETE FROM tamper_events WHERE employee_id IS NULL; -- none: every device had an employee until now
ALTER TABLE tamper_events ALTER COLUMN employee_id SET NOT NULL;
CREATE INDEX tamper_events_employee ON tamper_events (company_id, employee_id);

-- Every insert takes the device's employee; an event about a deleted employee's device is dropped.
CREATE FUNCTION tamper_events_employee() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT employee_id INTO NEW.employee_id FROM devices WHERE id = NEW.device_id;
  IF NEW.employee_id IS NULL THEN RETURN NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tamper_events_employee BEFORE INSERT ON tamper_events FOR EACH ROW EXECUTE FUNCTION tamper_events_employee();

-- ---------------------------------------------------------------- every employee row cascades
-- No employee was ever deleted, so these find nothing; they make the new keys safe to add.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['app_sessions', 'url_visits', 'activity_buckets', 'idle_intervals', 'screenshots',
      'notice_acknowledgements', 'tamper_events', 'usage_hours', 'usage_apps', 'usage_domains'] LOOP
    EXECUTE format('DELETE FROM %I x WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE e.id = x.employee_id AND e.company_id = x.company_id)', t);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id) ON DELETE CASCADE',
      t, t || '_employee_fkey');
  END LOOP;
END $$;
CREATE INDEX notice_acknowledgements_employee ON notice_acknowledgements (company_id, employee_id);

-- ---------------------------------------------------------------- archive goes
DELETE FROM employees WHERE archived_at IS NOT NULL; -- their devices are released: the archive trigger required it

DROP TRIGGER employees_archive ON employees;
DROP FUNCTION employees_archive_check();
DROP INDEX employees_email;
ALTER TABLE employees DROP CONSTRAINT employees_email_required;
ALTER TABLE employees DROP COLUMN archived_at;
ALTER TABLE employees ALTER COLUMN email SET NOT NULL;
CREATE UNIQUE INDEX employees_email ON employees (company_id, email);

COMMIT;
