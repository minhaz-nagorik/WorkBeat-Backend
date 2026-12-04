> **Read first — this task list is not the requirement.**
> Capability: `employee-directory`. Run `cd docs && openspec show bulk-delete-employees`.

## 1. API

- [x] 1.1 `POST /v1/employees/delete` (`removeMany`): scope check, release, delete, all in one transaction
- [x] 1.2 `changes.ts`: one change naming everyone
- [x] 1.3 `portal-api.md`
- [x] 1.3a `DELETE /v1/employees/:id` removed (route, approval entry, docs); smoke uses the bulk route
- [x] 1.4 Smoke: empty list, no permission, unknown ID deletes nothing, duplicates counted once
- [ ] 1.5 Run `smoke:portal` against a `_test` database
