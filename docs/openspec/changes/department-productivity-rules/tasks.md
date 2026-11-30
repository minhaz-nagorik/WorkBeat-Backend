> **Read first — this task list is not the requirement.**
> Capabilities: `productivity-rules`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show department-productivity-rules`.

## 1. Database

- [x] 1.1 `0024_department_productivity_rules.sql`: `department` column, unique index with the department
- [x] 1.2 `db/tests/0024_department_productivity_rules_test.sql`

## 2. API

- [x] 2.1 `policy.controller.ts`: `department` on list, create and update responses; create accepts it
- [x] 2.2 `reports.controller.ts`: category per (name, employee department) in daily totals, ranked lists and exports
- [x] 2.3 `changes.ts`: the approval summary names the department
- [x] 2.4 `portal-api.md`: productivity-rules and reports sections
