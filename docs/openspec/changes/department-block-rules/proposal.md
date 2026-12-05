## Why

The block list covers the whole company, so a site cannot be blocked for Sales but left open for Marketing. The
product owner asked for block lists per department, the way productivity rules already work (5 Dec 2026).

## What Changes

- **`department` on a block rule**: optional text. Without it the rule blocks the site for the whole company, as
  today; with it the rule blocks the site only on devices of employees whose department has that name, ignoring
  case and surrounding spaces.
- **Blocks add up**: a device receives the company rules plus the rules for its employee's department. A department
  rule never lifts a company block. An employee with no department receives only company rules.
- **One site, one scope**: a site (type and pattern) is blocked either for the whole company or for chosen
  departments, never both, so the console can show one row per site.
- **Routes**, as `rules-for-chosen-departments` did for productivity rules: `POST /v1/block-rules` takes
  `departments` (1–200 names) or none for the whole company and adds one rule per department in one transaction.
  New `POST /v1/block-rules/replace` and `POST /v1/block-rules/delete` change or delete a site's rules as a group.
  `PATCH` and `DELETE /v1/block-rules/:id` are removed once the console no longer calls them.
- **Policy**: `GET /v1/agents/policy` filters `block_rules[]` by the device's employee's department. The agents
  read the same list as today and need no change.
- **Moving an employee to another department** raises their `policy_version`, so their devices pick up the new list.
- **CSV import** of blocked websites takes an optional department column.
- **`db/migrations/0029_department_block_rules.sql`**: `block_rules.department`, the unique index gains the
  department, and a trigger bumps the employee's settings version when `employees.department` changes.

## Capabilities

### Modified Capabilities

- `block-rules`: a rule may name departments; group replace and delete.
- `agent-policy`: `block_rules[]` is resolved for the device's employee.
- `import-policy-lists`: blocked-website lines take an optional department.

## Out of scope

- An exception that opens a company-blocked site for one department ("blocked for everyone except Marketing").
  See design.md, open question 1.
- Private sites (`sensitive_domains`) stay company-wide.
