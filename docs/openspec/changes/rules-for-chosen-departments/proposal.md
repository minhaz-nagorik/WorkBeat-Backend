## Why

An admin who wants a rule for three departments must add it three times. The product owner wants to choose the
departments a rule applies to, or the whole company, in one step (5 Dec 2026).

## What Changes

- `POST /v1/productivity-rules` also takes `departments`, an array of 1–200 names, instead of `department`. It adds
  one rule per department in one transaction, all or nothing, and one approval for a member. The response is the
  array of rules.
- New `POST /v1/productivity-rules/replace` and `POST /v1/productivity-rules/delete` change or delete a group of
  rules, such as one app's rules for several departments, in one transaction and one approval.
- `PATCH` and `DELETE /v1/productivity-rules/:id` are removed: the console no longer calls them.
- Rules stay one department each, so matching and reports are unchanged. No migration.

## Capabilities

### Modified Capabilities

- `productivity-rules`: one add for several departments.
