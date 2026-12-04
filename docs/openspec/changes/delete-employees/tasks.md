> **Read first — this task list is not the requirement.**
> Capabilities: `employee-directory`, `usage-reports`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show delete-employees`.

## 1. Database

- [x] 1.1 `0028_delete_employees.sql`: cascades, devices `SET NULL (employee_id)`, alerts' `employee_id`, `storage_deletions` queue, archive dropped, archived employees deleted
- [x] 1.2 `db/tests/0028_delete_employees_test.sql`; older self-checks moved from archive to delete

## 2. API

- [x] 2.1 `employees.controller.ts`: delete releases live devices, then deletes; restore, `archived` filter and import `email_archived` gone
- [x] 2.2 `device.ts`: a device with no employee gets `DEVICE_RELEASED` with `upload_until` = `released_at`
- [x] 2.3 `cleanup.ts`: drains `storage_deletions`; retention deletes set `app.files_removed`
- [x] 2.4 `auth.ts`, `reports.controller.ts`, `install.controller.ts`: no `archived_at` filter
- [x] 2.5 `changes.ts`: restore entry gone; delete summary
- [x] 2.6 `portal-api.md`, `agent-contract.md`, `data-model.md`
- [x] 2.7 `smoke:portal` and `smoke:cleanup`
