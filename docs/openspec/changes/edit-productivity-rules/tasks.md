> **Read first — this task list is not the requirement.**
> Capabilities: `productivity-rules`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show edit-productivity-rules`.

## 1. API

- [x] 1.1 `policy.controller.ts`: `PATCH /v1/productivity-rules/:id` takes every field, checked like `POST`
- [x] 1.2 `changes.ts`: the pending change's summary names the new values
- [x] 1.3 `portal-api.md`: the PATCH section
- [x] 1.4 `smoke:portal`: edit pattern, department and type; duplicate → 409; bad domain → 422

## 2. Console

- [ ] 2.1 Productivity rules page: an Edit dialog for type, pattern, department and category
