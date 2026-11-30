> **Read first — this task list is not the requirement.**
> Capabilities: `company-pauses`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show company-pauses`.

## 1. Schema

- [x] 1.1 `db/migrations/0023_company_pauses.sql`: `company_pauses`, no-overlap constraint, RLS, policy bump, `changes` resource `company_pause`; self-check in `db/tests/`

## 2. API

- [x] 2.1 `GET|POST /v1/company/pauses`, `PATCH /v1/company/pauses/:pause_id`, `POST /v1/company/pauses/:pause_id/cancel`
- [x] 2.2 Maker-checker entries for the three writes
- [x] 2.3 Policy `monitoring_pauses[]` and heartbeat `monitoring_pause` include company pauses
- [x] 2.4 Device `paused` badge, employee presence and report paused days include company pauses
- [x] 2.5 `GET /v1/company/status` returns `company_pause`
- [x] 2.6 `smoke:portal` covers company pauses
