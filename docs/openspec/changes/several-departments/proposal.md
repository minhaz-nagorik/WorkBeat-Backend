## Why

A person can work for more than one department (for example Sales and Design), but an employee has one free-text
department today. The product owner wants an employee to belong to several departments, with department policies,
filters and imports following all of them (9 Dec 2026).

## What Changes

- Migration 0034 replaces `employees.department` (text) with `employees.departments` (text[], first = the old
  value). Names stay free text, matched ignoring case and surrounding spaces; at most 50, none repeated.
- `GET/POST/PATCH /v1/employees` read and write `departments` (array) instead of `department`.
- Employee CSV import: the department cell may list several names separated by commas, quoted or not. When the
  commas spill into later cells, a final cell containing `@` is the manager email and the cells between are
  departments, so old files keep working.
- Policies for a person in several departments (product owner, 9 Dec 2026):
  - productivity rules: a department rule beats a company rule; among department rules a longer domain match wins,
    then productive beats neutral beats unproductive;
  - block rules: a department block applies only when every one of the person's departments blocks that site;
  - can use dev devices: an allowing department wins (owner, 8 Dec 2026, already in 0032); a department storage
    setting (none since 0033) follows the same: an allowing one wins.
- Reports filtered by `department` include everyone who has that department (any case), with all their time.
- Agents: unchanged. The compiled policy has the same shape; the install picker's `employees[].department` stays a
  string (the departments joined with `, `, or null).

## Capabilities

### New Capabilities

- `employee-departments`: an employee has several departments, and what follows from that.
