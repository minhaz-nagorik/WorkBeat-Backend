## Why

Only a productivity rule's category can be changed. A wrong pattern, type or department means deleting the rule
and adding another, which is two approvals and loses the rule's identity. Every field must be editable, and the
edit goes through approval like any other change (product owner, 4 Dec 2026).

## What Changes

- **`PATCH /v1/productivity-rules/:id`** accepts `match_type`, `pattern`, `category` and `department`, each
  optional, at least one. Omitted fields keep their value. The same checks as `POST` apply to the result.
- The route stays in the approval list (`change-approvals`): a member's edit, or a Company Admin's while another
  Company Admin exists, waits for approval; a lone Company Admin's edit applies at once. The pending change's
  summary names the new values.
- Reports still categorise at read time from the current rules: an edit re-categorises history, as today.
- No schema change, no agent change.

## Capabilities

### Modified Capabilities

- `productivity-rules`: a rule's type, pattern and department can be edited, not only its category.
