## Why

Deleting employees one at a time is slow when a team leaves or a test company is cleared. The product owner asked
for selecting several employees, or everyone, and deleting them together (5 Dec 2026).

## What Changes

- **`POST /v1/employees/delete`** with `{ ids }` (1 to 5000) deletes every listed employee exactly as
  `DELETE /v1/employees/:id` (change `delete-employees`), in one transaction: their live devices are released, then
  everything of theirs cascades.
- All or nothing: any ID unknown, of another company, or outside a team-only caller's team returns `404` and nothing
  is deleted.
- A member's bulk delete waits for approval as **one** change whose summary names everyone in it.
- **Removed:** `DELETE /v1/employees/:id`. The console deletes only through the selection, so one employee is
  deleted with a one-ID list. **BREAKING** for any client of the old route; a pending change stored for it fails on approval.

## Capabilities

### Modified Capabilities

- `employee-directory`: a bulk delete route replaces the single delete.

## Impact

- Code: `employees.controller.ts` (`removeMany`), `changes.ts`; smoke test in `smoke-portal.ts`. No migration.
