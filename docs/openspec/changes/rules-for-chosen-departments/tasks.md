> **Read first — this task list is not the requirement.**
> Capability: `productivity-rules`. Run `cd docs && openspec show rules-for-chosen-departments`.

## 1. API

- [x] 1.1 `departments` on `POST /v1/productivity-rules`; one transaction
- [x] 1.2 `changes.ts` summary names the departments
- [x] 1.3 `portal-api.md`; smoke: two departments, a clash adds nothing, an empty list is 422
- [x] 1.3a `replace` and `delete` group routes; smoke covers both
- [x] 1.3b `PATCH`/`DELETE /v1/productivity-rules/:id` removed (routes, approval entries, docs); smoke edits through replace
- [x] 1.4 Live check against `workbeat_dev`
- [ ] 1.5 Run `smoke:portal` against a `_test` database
