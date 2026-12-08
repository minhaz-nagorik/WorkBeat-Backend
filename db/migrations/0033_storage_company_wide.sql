-- Removable storage is now blocked or allowed for the whole company only (owner, 8 Dec 2026). The console no longer
-- offers a department or personal storage choice, so old ones are cleared here instead of lingering until a save.
-- Departments keep only "can use dev devices". The 0030 trigger and settings_policy_bump (0001) re-send the policy.
BEGIN;
DELETE FROM removable_storage_departments WHERE allow_dev_devices IS NOT TRUE;
UPDATE removable_storage_departments SET block = NULL WHERE block IS NOT NULL;
UPDATE employee_monitoring_settings SET block_removable_storage = NULL WHERE block_removable_storage IS NOT NULL;
COMMIT;
