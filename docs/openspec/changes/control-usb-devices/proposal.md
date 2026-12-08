## Why

Company data leaves on USB sticks, and admins cannot see which devices were plugged into which computer
or stop it. The product owner ruled on 8 Dec 2026 that the agents report every external USB device with
its connect and remove times, and block removable storage at company, department or employee level, the
company default being on. One contract binds the backend, both agents and the admin console
(`usb-device-control-contract.md`).

## What Changes

- **`POST /v1/agents/usb-connections`**: one connection per request, idempotent on `id`, sent again with
  `removed_at` on removal. One `usb_connections` row per connection (B45).
- **`POST /v1/agents/usb-runs`**: at every agent service start; closes the previous runs' open connections
  as estimated (B46).
- **Policy field `block_removable_storage`**: always sent, resolved employee, else department, else company (B44).
- **`GET /v1/usb-connections`**: connections for the console, filters and cursor, `devices.view`, team-only scoping.
- **`GET|PUT /v1/policy/removable-storage`**: the company switch and department overrides; a member's write
  is a maker-checker change of resource `removable_storage`.
- **Monitoring settings** carry `block_removable_storage` (`true`, `false`, `null`) and
  `block_removable_storage_effective`.
- **Retention**: ended connections past `data_retention_days` are deleted by `/cron/cleanup` (B47).
- **`db/migrations/0030_control_usb_devices.sql`**: `usb_connections`, `companies.block_removable_storage`,
  `removable_storage_departments`, `employee_monitoring_settings.block_removable_storage`, the
  `removable_storage_blocked()` resolver, policy-version triggers and the `changes` resource.

## Capabilities

### New Capabilities

- `usb-connections`: the two agent routes, their idempotency and the stored connection.
- `usb-history`: the console's list of connections.
- `removable-storage-blocking`: the three levels, their routes and the policy field.

### Modified Capabilities

None. The policy gains one field; the monitoring-settings routes gain two.

## Impact

- Consumed by the Mac and Windows agents (`control-usb-devices` in each) and the admin console.
- Agent contract: two new routes and one new policy field; no existing field, status or `code` changes.
- Out of scope (owner): Endpoint Security, read-only mode, allow lists by serial, sequence numbers, OS log
  reading, Bluetooth, blocking phones on Mac, notice text changes.
