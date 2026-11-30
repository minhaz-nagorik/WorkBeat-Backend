> **Read first — this task list is not the requirement.**
> Capabilities: `staff-uninstall-token-reissue`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show staff-uninstall-token-reissue`.

## 1. API

- [x] 1.1 `POST /v1/staff/companies/:id/uninstall-token/reissue` in `staff.controller.ts`
- [x] 1.2 Email the new token to every enabled `company_admin` after commit; never logged
- [x] 1.3 `smoke:portal` staff section covers it
