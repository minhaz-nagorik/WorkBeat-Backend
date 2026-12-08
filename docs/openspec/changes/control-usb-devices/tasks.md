> **Read first — this task list is not the requirement.**
> Capabilities: `usb-connections`, `usb-history`, `removable-storage-blocking`. Run `cd docs && openspec show control-usb-devices`.
> Contract: [agent-contract.md](../../../core/api/agent-contract.md).

## 1. Database

- [x] 1.1 `0030_control_usb_devices.sql`: `usb_connections` (RLS, grants, employee and device cascade, `usb_key`, indexes)
- [x] 1.2 Same migration: `companies.block_removable_storage` in `companies_policy_bump`; `removable_storage_departments` with its bump trigger; `employee_monitoring_settings.block_removable_storage`; `removable_storage_blocked()`; `changes` resource `removable_storage`
- [x] 1.3 `db/tests/0030_control_usb_devices_test.sql`

## 2. API

- [x] 2.1 `contract.ts`: `usbConnectionBody`, `usbRunBody`
- [x] 2.2 `POST /v1/agents/usb-connections` and `POST /v1/agents/usb-runs`
- [x] 2.3 `policy.ts`: `block_removable_storage`
- [x] 2.4 `GET /v1/usb-connections`
- [x] 2.5 `GET|PUT /v1/policy/removable-storage`, approval entry and summary
- [x] 2.6 Monitoring settings: `block_removable_storage`, `block_removable_storage_effective`
- [x] 2.7 `cleanup.ts`: ended connections past retention
- [x] 2.8 `agent-contract.md`, `mac-agent-api.md`, `windows-agent-api.md`, `portal-api.md`, `webhooks-and-cron.md`

## 3. Tests

- [x] 3.1 Unit (`usb-devices.test.ts`): bodies, query filters, cursor, duplicate departments, approval summary
- [x] 3.2 SQL self-check: `usb_key`, removal constraints, RLS, resolution order, version bumps, employee deletion
- [x] 3.3 `smoke`: policy field, run, connection 201/200, new run closes 1 then 0, exact removal 200, bad body 422
- [ ] 3.4 Integration: connection from another computer → 409; removal cap at now; estimate replaced by exact, never the reverse
- [ ] 3.5 Integration: team-only user sees only their team; tenant isolation of `GET /v1/usb-connections`; member's `PUT /v1/policy/removable-storage` → `202`
- [ ] 3.6 Cron: cleanup deletes an ended connection past retention and keeps an open one
