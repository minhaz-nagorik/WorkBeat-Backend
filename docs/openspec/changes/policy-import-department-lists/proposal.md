## Why

A productivity-rule or blocked-website import line with several departments, like `"Sales, Marketing"`, made one rule for a department named "Sales, Marketing". An unquoted list was cut to its first department. The add dialog already applies one rule to several departments, and imports need to do the same (owner, 6 Dec 2026).

## What Changes

- The department cell of both imports is a comma-separated list. Each line adds one rule per department, all or nothing.
- Cells after the department column are read as more departments, so an unquoted `Sales, Marketing` works too.
- `repeated`, `exists`, `scope_mixed` and `department_unknown` apply to each department of a line.
- `created` counts rules. The pending-change summary for a block import says "block rules".

## Impact

- Capability: `import-policy-lists` (one requirement added; no route, field or code change).
- Code: `portal/csv-import.ts` (`checkLines` takes several keys and rows per line, `departmentList`), `portal/policy.controller.ts`, `changes.ts`.
