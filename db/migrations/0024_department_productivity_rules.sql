-- Productivity rules per department (department-productivity-rules). NULL = the whole company.
-- A department rule covers employees whose department matches, ignoring case and surrounding spaces.
-- Self-check: db/tests/0024_department_productivity_rules_test.sql.
BEGIN;
ALTER TABLE productivity_rules ADD COLUMN department text
  CONSTRAINT productivity_rules_department_check CHECK (department IS NULL OR (btrim(department) <> '' AND length(department) <= 200));
DROP INDEX productivity_rules_unique;
CREATE UNIQUE INDEX productivity_rules_unique ON productivity_rules (company_id, lower(btrim(coalesce(department, ''))), match_type, lower(pattern));
COMMIT;
