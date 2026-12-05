## Context

Block rules are one company-wide list (`block_rules.company_id`), carried whole in every device's policy
(`docs/domain/policy-resolution.md`). Departments are free text on `employees.department`; productivity rules
already match them ignoring case and surrounding spaces (`0024_department_productivity_rules.sql`).

## Decisions

1. **Same shape as productivity rules.** One `block_rules` row per department, `department` NULL for the whole
   company. Matching uses `lower(btrim(department))`. No departments table, so a department disappears from
   rules' reach when no employee has it any more, exactly as for productivity rules.
2. **Union, not override.** Productivity rules pick one category, so a department rule wins. A block is a yes/no
   per site, so the device gets `company rules ∪ its department's rules`. Lifting a company block for a
   department would be a different feature (allow-exceptions) and is left out.
3. **One scope per site.** For one company, type and `lower(pattern)` there is either one row with NULL
   department or rows with departments. The unique index `(company_id, lower(btrim(coalesce(department,''))),
   type, lower(pattern))` stops exact repeats; the trigger `block_rules_scope` (0029) refuses the mix with SQLSTATE
   `23505`, which the API already answers as `409 CONFLICT`. It takes a transaction advisory lock per site first,
   so two concurrent adds of different scopes cannot both pass. Being in the database, it also covers the import
   and approval replays. Widening a department rule to the whole company is a replace.
4. **Version.** Every block-rule write keeps bumping `companies.policy_version` (existing trigger). Devices outside
   the department re-fetch and get the same rules; that is one extra fetch per change and keeps the B5 rule
   simple. A change of `employees.department` touches the employee's `employee_monitoring_settings` row, which
   bumps its version (same pattern as `pauses_policy_bump`).
5. **Roles unchanged.** `company_admin` and `it_admin` write (IT through change approval), `manager` reads. A
   replace or group delete is one approval, its summary naming the site and departments.
6. **Route removal.** `PATCH`/`DELETE /v1/block-rules/:id` stay until the console ships the group routes, then are
   removed in the same release as the console change, as `rules-for-chosen-departments` did.

## Risks

- **Renamed department.** Changing employees from "Sales" to "Sales team" leaves Sales rules matching nobody, so
  those sites open for them. The console must show a rule whose department has no employees (see console change).
- **Misspelt department in an import** blocks nothing. The import `/check` flags a department no employee has as
  `department_unknown`, a warning that does not block the import.

## Open questions (product owner)

1. Is "block for everyone except one department" needed? Today it can be done only by ticking every other
   department, and a new department would then not be blocked.
2. Should employees with no department get department rules of any kind? Proposed: no, company rules only.
