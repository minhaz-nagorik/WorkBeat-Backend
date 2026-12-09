-- An employee belongs to several departments (several-departments, product owner 9 Dec 2026).
-- employees.department (text) becomes employees.departments (text[]); the old value is the first and only one.
-- Names stay free text, matched ignoring case and surrounding spaces. Self-check: db/tests/0034_employee_departments_test.sql.
BEGIN;

-- The match keys of a department list: trimmed, lower case, distinct, sorted. Equal lists of keys = same departments.
CREATE FUNCTION dept_keys(d text[]) RETURNS text[] LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT coalesce(array_agg(DISTINCT lower(btrim(x)) ORDER BY lower(btrim(x))), '{}') FROM unnest(d) x WHERE btrim(x) <> ''
$$;
-- 0–50 names, each 1–200 characters and trimmed, none repeated ignoring case.
CREATE FUNCTION departments_valid(d text[]) RETURNS bool LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT cardinality(d) <= 50 AND cardinality(dept_keys(d)) = cardinality(d)
     AND NOT EXISTS (SELECT 1 FROM unnest(d) x WHERE x IS NULL OR x <> btrim(x) OR length(x) > 200)
$$;

ALTER TABLE employees ADD COLUMN departments text[] NOT NULL DEFAULT '{}'
  CONSTRAINT employees_departments_check CHECK (departments_valid(departments));
UPDATE employees SET departments = ARRAY[left(btrim(department), 200)] WHERE btrim(department) <> '';

DROP TRIGGER employees_department_policy ON employees;
ALTER TABLE employees DROP COLUMN department;

-- A departments change changes the employee's department rules, so their policy version must rise (B5).
CREATE OR REPLACE FUNCTION employees_department_policy_bump() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF dept_keys(NEW.departments) IS DISTINCT FROM dept_keys(OLD.departments) THEN
    UPDATE employee_monitoring_settings SET updated_at = now() WHERE employee_id = NEW.id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER employees_department_policy AFTER UPDATE OF departments ON employees
  FOR EACH ROW EXECUTE FUNCTION employees_department_policy_bump();

CREATE OR REPLACE FUNCTION removable_storage_departments_policy_bump() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE employee_monitoring_settings s SET updated_at = now()
    FROM employees e
   WHERE e.id = s.employee_id AND e.company_id = coalesce(NEW.company_id, OLD.company_id)
     AND (lower(btrim(NEW.department)) = ANY (dept_keys(e.departments)) OR lower(btrim(OLD.department)) = ANY (dept_keys(e.departments)));
  RETURN NULL;
END $$;

-- The employee's own choice, else their departments' (an allowing one wins), else the company's (B44).
CREATE OR REPLACE FUNCTION removable_storage_blocked(emp uuid) RETURNS bool LANGUAGE sql STABLE AS $$
  SELECT coalesce(s.block_removable_storage,
                  (SELECT bool_and(r.block) FROM removable_storage_departments r
                    WHERE r.company_id = e.company_id AND lower(btrim(r.department)) = ANY (dept_keys(e.departments))),
                  c.block_removable_storage)
    FROM employees e JOIN employee_monitoring_settings s ON s.employee_id = e.id JOIN companies c ON c.id = e.company_id
   WHERE e.id = emp
$$;

-- The employee's own choice, else an allowing department (owner, 8 Dec 2026), else no (B49).
CREATE OR REPLACE FUNCTION dev_devices_allowed(emp uuid) RETURNS bool LANGUAGE sql STABLE AS $$
  SELECT coalesce(s.allow_dev_devices,
                  (SELECT bool_or(r.allow_dev_devices) FROM removable_storage_departments r
                    WHERE r.company_id = e.company_id AND lower(btrim(r.department)) = ANY (dept_keys(e.departments))),
                  false)
    FROM employees e JOIN employee_monitoring_settings s ON s.employee_id = e.id
   WHERE e.id = emp
$$;
COMMIT;
