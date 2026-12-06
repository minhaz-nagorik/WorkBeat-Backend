> **Read first — this task list is not the requirement.**
> Capabilities: `block-rules`, `agent-policy`, `import-policy-lists`. Run `cd docs && openspec show department-block-rules`.

## 1. Database

- [x] 1.1 `0029_department_block_rules.sql`: `department` column with the 0024 check, unique index with the department
- [x] 1.2 Same migration: trigger on `UPDATE OF department ON employees` touching the employee's settings row
- [x] 1.3 `db/tests/0029_department_block_rules_test.sql`

## 2. API

- [x] 2.1 `policy.controller.ts`: `departments` on create; `department` in list and responses; one-scope trigger in 0029 under an advisory lock
- [x] 2.2 `POST /v1/block-rules/replace` and `/delete`; `changes.ts` approval summaries name the departments
- [x] 2.3 `policy.ts`: `block_rules[]` filtered by the device's employee's department
- [x] 2.4 Block-list import and `/check`: optional department column, `department_unknown` warning
- [x] 2.5 `portal-api.md`, `policy-resolution.md` table rows (agent contract unchanged: same fields, filtered)
- [ ] 2.6 After the console ships: remove `PATCH`/`DELETE /v1/block-rules/:id` (routes, approval entries, docs)

## 3. Tests

- [x] 3.1 Smoke: two departments, a mixed-scope `409`, replace, group delete, empty list `422`
- [x] 3.2 Smoke: a Sales device gets the Sales rule, an Engineering device does not, a no-department device gets company rules only
- [x] 3.3 Smoke: moving an employee to Sales raises their device's `policy_version` and adds the rule
- [x] 3.3a Live check of 3.1–3.3 against `workbeat_dev` (the full `smoke:portal` stops earlier, at an unrelated `it_admin` employee-import `403`)
- [ ] 3.4 Run `smoke:portal` against a `_test` database
