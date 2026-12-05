-- Block rules per department (department-block-rules). NULL = the whole company.
-- A department rule covers employees whose department matches, ignoring case and surrounding spaces.
-- A site (company, type, pattern) is blocked either for the whole company or for departments, never both.
-- Self-check: db/tests/0029_department_block_rules_test.sql.
BEGIN;
ALTER TABLE block_rules ADD COLUMN department text
  CONSTRAINT block_rules_department_check CHECK (department IS NULL OR (btrim(department) <> '' AND length(department) <= 200));
DROP INDEX block_rules_unique;
CREATE UNIQUE INDEX block_rules_unique ON block_rules (company_id, lower(btrim(coalesce(department, ''))), type, lower(pattern));

-- One scope per site. The advisory lock makes a concurrent add of the other scope wait for this one to
-- commit; each query below then sees it (READ COMMITTED). 23505 → the API answers 409 CONFLICT.
CREATE FUNCTION block_rules_one_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.company_id::text || '|' || NEW.type || '|' || lower(NEW.pattern), 29));
  IF EXISTS (SELECT 1 FROM block_rules
              WHERE company_id = NEW.company_id AND type = NEW.type AND lower(pattern) = lower(NEW.pattern)
                AND id <> NEW.id AND (department IS NULL) <> (NEW.department IS NULL)) THEN
    RAISE EXCEPTION 'BLOCK_RULE_SCOPE_MIXED' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER block_rules_scope BEFORE INSERT OR UPDATE OF type, pattern, department ON block_rules
  FOR EACH ROW EXECUTE FUNCTION block_rules_one_scope();

-- A department change changes the employee's block rules, so their policy version must rise (B5).
CREATE FUNCTION employees_department_policy_bump() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF lower(btrim(coalesce(NEW.department, ''))) IS DISTINCT FROM lower(btrim(coalesce(OLD.department, ''))) THEN
    UPDATE employee_monitoring_settings SET updated_at = now() WHERE employee_id = NEW.id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER employees_department_policy AFTER UPDATE OF department ON employees
  FOR EACH ROW EXECUTE FUNCTION employees_department_policy_bump();
COMMIT;
