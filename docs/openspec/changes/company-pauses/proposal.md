## Why

Monitoring can be paused for one employee (D31), but not for everyone at once. A public holiday, a
company event or an office closure means pausing each employee one by one, and a new employee is not
covered. The product owner asked for one pause that covers every device of the company (30 Nov 2026).

## What Changes

- **`company_pauses`** (`db/migrations/0025_company_pauses.sql`): like `monitoring_pauses`, but for the
  company. Live company pauses never overlap each other. Every write raises the company's `policy_version`.
- **`GET|POST /v1/company/pauses`, `PATCH /v1/company/pauses/:pause_id`, `POST /v1/company/pauses/:pause_id/cancel`**:
  `employees.view` reads them; `employees.edit` creates, extends and cancels them. A member's write waits for approval
  (resource `company_pause`).
- **The agents get company pauses as ordinary pauses**: in `monitoring_pauses[]` of the policy, and in the
  heartbeat's `monitoring_pause` (with overlaps, the pause in force that ends last). No field, status or
  `code` changes, so neither agent changes.
- **Paused everywhere the portal shows it**: the device `paused` badge, employee presence `paused`, and
  paused days in reports count company pauses.
- **`GET /v1/company/status`** carries `company_pause`: the one in force, else the next one, or `null`.
- A pause created with no start, or a start a moment ago, starts at the database's `now()`, so it is
  `active` in its own response (employee pauses too).

## Capabilities

### New Capabilities

- `company-pauses`: scheduling, extending and cancelling a pause for the whole company, and how it reaches the devices.
