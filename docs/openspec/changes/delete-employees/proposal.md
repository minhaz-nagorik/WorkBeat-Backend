## Why

Archiving kept a departed employee's record and history for a possible return (D46). The product owner wants a
real delete instead: removing an employee removes everything recorded about them, and archive goes
(product owner, 5 Dec 2026). This overrides D46's "restore, not create again".

## What Changes

- **`DELETE /v1/employees/:id`** deletes the employee. Any user with `employees.edit` may do it; a member's delete
  waits for approval as before. **BREAKING**: it no longer archives.
- **Devices first, automatically:** every device of the employee not yet released is released in the same
  transaction, exactly as `POST /v1/devices/:id/release`. The console warns before deleting an employee with
  devices.
- **Everything cascades** (`0028_delete_employees.sql`): settings, pauses, enrollment tokens, activity,
  summaries, screenshots, notice acknowledgements and alerts reference the employee with `ON DELETE CASCADE`;
  the API never deletes them table by table. Alerts get an `employee_id`, filled from the device on insert.
- **Devices outlive their employee:** `devices.employee_id` becomes nullable with `ON DELETE SET NULL`, so the
  released device row stays and its agent gets the normal `401 DEVICE_RELEASED`, with `upload_until` =
  `released_at` (nothing more is stored). Such devices appear in no list. The macOS agent already wipes at
  once on that answer; the Windows agent does from W121 (change `release-without-upload-window`).
- **Screenshot files:** a deleted screenshot row queues its R2 path in `storage_deletions`; `/cron/cleanup`
  removes queued files. The retention job, which removes files itself, queues none.
- **Archive goes:** `archived_at`, `POST /v1/employees/:id/restore`, `GET /v1/employees?archived=true`, the
  import's `email_archived` reason and `archived` list, and the archive guard trigger. Employees archived before
  the migration are deleted by it. `employees.email` becomes `NOT NULL`, unique per company.
- Reports never counted deleted employees' rows, which are gone; past totals drop them.

Requirements in other capabilities that name an archived employee are restated (MODIFIED) with a deleted
one: reads of a deleted employee answer `404 NOT_FOUND`, and a deleted employee's enrollment token is gone
(`404 ENROLLMENT_TOKEN_INVALID`).

## Capabilities

### Modified Capabilities

- `employee-directory`: delete replaces archive and restore.
- `usage-reports`: totals no longer have archived employees to leave out; a deleted employee's report is `404`.
- `license-validation`, `device-enrollment`: a deleted employee is not offered and cannot be enrolled.
- `screenshot-access`, `notice-acknowledgement`, `manager-teams`: a deleted employee is not found.
- `device-status`: a deleted employee's devices are not listed.
- `dashboard-summary`: today's totals lose a deleted employee's hours.
