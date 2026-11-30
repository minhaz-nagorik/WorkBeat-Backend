## Purpose

Company pauses: a window, set for the whole company, during which every device of the company collects
nothing and blocks nothing, and how it reaches the devices.

## ADDED Requirements

### Requirement: A pause is scheduled for the whole company
<!-- source: B38 · D31 -->
`POST /v1/company/pauses` SHALL accept from a user with `employees.edit` `starts_at` (omitted means the server's now), `ends_at`, `reason` (`public_holiday`, `company_event`, `office_closure`, `other`) and `note`, and write a `company_pauses` row with `created_by`. A `starts_at` before now by more than the clock tolerance, or an `ends_at` not after `starts_at`, MUST return `422 VALIDATION_FAILED`.

#### Scenario: Pause everyone for a public holiday
- **WHEN** a company admin posts `{ "starts_at": "<tomorrow 00:00>", "ends_at": "<tomorrow 23:59>", "reason": "public_holiday" }`
- **THEN** the response is `201` with the pause `id`, which is the agents' `pause_id`, and `status` `scheduled`

#### Scenario: Pause everyone now
- **WHEN** a company admin posts only `ends_at` and `reason`
- **THEN** `starts_at` is the server time of the request and `status` is `active`

#### Scenario: A start in the past
- **WHEN** a company admin posts a `starts_at` of yesterday
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` and nothing is written

#### Scenario: A member asks
- **WHEN** a member whose role has `employees.edit` posts a pause
- **THEN** the response is `202` with a change of resource `company_pause`, and no pause exists until a Company Admin approves it

### Requirement: Company pauses never overlap each other
<!-- source: B38 · D31 -->
A create or extension that would make two non-cancelled pauses of the same company overlap in time SHALL return `409 CONFLICT` and change nothing. A company pause MUST NOT be refused because it overlaps an employee's pause.

#### Scenario: A second company pause inside the first
- **WHEN** the company is paused 1–3 June and a pause for 2 June is added
- **THEN** the response is `409` with `code` `CONFLICT`

#### Scenario: An employee already on leave
- **WHEN** an employee is paused 1–10 June and a company pause for 5 June is added
- **THEN** the company pause is created

### Requirement: A company pause is extended or cancelled, never deleted
<!-- source: B38 · D31 · D32 -->
`PATCH /v1/company/pauses/:pause_id` SHALL let a user with `employees.edit` change `ends_at`, which MUST stay after `starts_at` and after now. `POST /v1/company/pauses/:pause_id/cancel` MUST set `cancelled_at` and `cancelled_by`. Either on a cancelled or ended pause MUST return `409 CONFLICT`; an unknown or another company's pause MUST return `404 NOT_FOUND`.

#### Scenario: The office reopens early
- **WHEN** a company admin cancels an active company pause
- **THEN** `cancelled_at` is set, the row remains, and its `status` is `cancelled`

#### Scenario: Cancelled twice
- **WHEN** a company admin cancels a company pause that is already cancelled
- **THEN** the response is `409` with `code` `CONFLICT`

### Requirement: Every device of the company receives the company pause
<!-- source: B38 · D31 · B5 · Mac report-device-health "monitoring-pause" -->
A company pause SHALL appear as `{ pause_id, starts_at, ends_at }` in `monitoring_pauses[]` of every device of the company, beside its employee's own pauses, while not cancelled and `ends_at` is after now. The heartbeat's `monitoring_pause` MUST be the pause in force among both, the one ending last when they overlap. Every create, extension or cancel MUST raise the company's `policy_version`.

#### Scenario: A company pause and an employee pause in force
- **WHEN** an employee's pause ends in two hours and a company pause in force ends in one
- **THEN** the heartbeat's `monitoring_pause` is the employee's pause and the policy lists both

#### Scenario: The company pause is cancelled
- **WHEN** a company admin cancels the company pause in force
- **THEN** the company's `policy_version` is higher than before and the next heartbeat's `monitoring_pause` is `null`

### Requirement: The portal shows a company pause as paused
<!-- source: B38 · B12 -->
`GET /v1/company/pauses` SHALL return the company's pauses with the fields of an employee's pause and the derived `status` to a user with `employees.view`. While a company pause is in force, every device MUST carry the `paused` badge, every employee's presence MUST be `paused`, and reports MUST mark the days it overlaps as paused. `GET /v1/company/status` MUST return `company_pause`: the pause in force, else the next scheduled one, else `null`.

#### Scenario: A banner for everyone
- **WHEN** a user of any role calls `GET /v1/company/status` while a company pause is scheduled for tomorrow
- **THEN** `company_pause` holds its `id`, `starts_at`, `ends_at`, `reason` and `status` `scheduled`
