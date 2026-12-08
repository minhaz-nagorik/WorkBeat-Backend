-- Self-check for 0033_storage_company_wide.sql. Run after all migrations:
--   psql -v ON_ERROR_STOP=1 -f db/tests/0033_storage_company_wide_test.sql
-- Read-only: no department or personal storage setting is left.

BEGIN;
SET LOCAL app.scope = 'system';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM removable_storage_departments WHERE block IS NOT NULL OR allow_dev_devices IS NOT TRUE) THEN
    RAISE EXCEPTION 'FAIL: a department storage setting is left';
  END IF;
  RAISE NOTICE 'ok  departments carry only dev devices';
  IF EXISTS (SELECT 1 FROM employee_monitoring_settings WHERE block_removable_storage IS NOT NULL) THEN
    RAISE EXCEPTION 'FAIL: a personal storage setting is left';
  END IF;
  RAISE NOTICE 'ok  no personal storage setting';
END $$;
ROLLBACK;
