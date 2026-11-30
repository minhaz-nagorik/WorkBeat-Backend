## Why

One company-wide list cannot say that YouTube is work for Marketing but not for Engineering. The
product owner asked for productivity rules per department (30 Nov 2026).

## What Changes

- **`department` on a productivity rule**: optional text. Without it the rule covers the whole
  company, as today; with it the rule covers only employees whose department has that name,
  ignoring case and surrounding spaces.
- **Which rule counts**: for an employee, a rule for their department wins over a company rule;
  then the longest matching domain; otherwise `neutral`.
- **Reports** categorise each app or domain per employee, using the employee's current department.
  Moving an employee to another department re-categorises their history, as editing a rule already does.
- **`GET /v1/reports/apps|websites`** may list one name twice, once per category, when departments
  count it differently.
- **`db/migrations/0024_department_productivity_rules.sql`**: `productivity_rules.department`, and the
  unique index gains the department.

## Capabilities

### Modified Capabilities

- `productivity-rules`: a rule may name a department, and reports resolve categories per employee.
