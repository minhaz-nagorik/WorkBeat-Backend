## Purpose

USB connections from the agents: each external USB device an agent sees, when it connected and when it
was removed, stored once per connection, and how a new agent service run closes what the last one left open.

## ADDED Requirements

### Requirement: A connection is stored once on its id
<!-- source: B45 · D13 · owner 8 Dec 2026 -->
`POST /v1/agents/usb-connections` with `X-Device-Key` SHALL write one `usb_connections` row with the device's company, employee and `hostname` snapshot and answer `201` `{ id, received_at }`. A repeat of the same `id` from the same device MUST answer `200` with the stored values. An `id` stored for another computer, or hidden by row-level security, MUST answer `409 IDEMPOTENCY_KEY_REUSED`.

#### Scenario: A USB stick is plugged in
- **WHEN** an agent posts the contract example with `removed_at` null
- **THEN** the response is `201` and the row has `usb_key` `0781:5581:4C530001230101117392` and `removed_at` null

#### Scenario: The same send again
- **WHEN** the agent resends the same body after a lost response
- **THEN** the response is `200` with the first `received_at` and there is still one row

#### Scenario: Another computer's id
- **WHEN** a second device posts a connection whose `id` the first device stored
- **THEN** the response is `409` with `code` `IDEMPOTENCY_KEY_REUSED` and nothing changes

### Requirement: Only the removal changes a stored connection
<!-- source: B45 · owner 8 Dec 2026 -->
A later send of a stored connection MUST NOT change its device fields or `connected_at`. Its `removed_at` SHALL be set once, with `removed_exact` true; an exact removal MUST replace an estimated one and MUST NOT be replaced. `connected_at` and `removed_at` MUST be capped at now, and a `removed_at` before `connected_at` MUST be stored as `connected_at`.

#### Scenario: The stick is removed
- **WHEN** the agent sends the same `id` with `removed_at` 42 minutes after `connected_at`
- **THEN** the response is `200`, `removed_exact` is true and the portal shows `duration_seconds` 2520

#### Scenario: A late exact removal after a restart
- **WHEN** a connection was closed as an estimate by `usb-runs` and its exact removal then arrives
- **THEN** `removed_at` becomes the exact time and `removed_exact` true

#### Scenario: A removal from the future
- **WHEN** `removed_at` is an hour after the server's now
- **THEN** `removed_at` is stored as now

### Requirement: Invalid connections are refused
<!-- source: owner 8 Dec 2026 · process-tamper-alerts -->
A body that does not match the contract (unknown `bus` or `kind`, ids outside 0..65535, text over 255 characters, a missing field) MUST answer `422 VALIDATION_FAILED` and write nothing. Authentication and billing MUST answer as on `POST /v1/agents/tamper` (`401`, `402`).

#### Scenario: An unknown kind
- **WHEN** an agent posts a connection with `kind` `printer`
- **THEN** the response is `422` with `code` `VALIDATION_FAILED`

### Requirement: A new service run closes the old run's connections
<!-- source: B46 · owner 8 Dec 2026 -->
`POST /v1/agents/usb-runs` `{ id, started_at }` SHALL set, on every connection of the calling device with `removed_at` null and a different `run_id`, `removed_at` = `started_at` capped at now and never before `connected_at`, and `removed_exact` false, and answer `200` `{ closed }`. A repeat MUST close nothing more. A bad body MUST answer `422`.

#### Scenario: The computer lost power
- **WHEN** two connections of run A are open and the agent posts `usb-runs` for run B
- **THEN** the response is `200` `{ "closed": 2 }` and both have `removed_exact` false

#### Scenario: The same run again
- **WHEN** the agent posts the same `usb-runs` body again
- **THEN** the response is `200` `{ "closed": 0 }`

### Requirement: A deleted employee's connections go with them
<!-- source: delete-employees · B47 -->
Deleting an employee SHALL delete their `usb_connections`. `/cron/cleanup` SHALL delete connections whose `removed_at` is older than the company's `data_retention_days`, and MUST keep open connections.

#### Scenario: Retention
- **WHEN** a company keeps 90 days, one connection ended 100 days ago and another opened 100 days ago is still open
- **THEN** cleanup deletes the first and keeps the second

### Requirement: A phone raises an alert while blocking is on
<!-- source: B48 · D46 · owner 8 Dec 2026 -->
When a new `usb_connections` row has `kind` `phone` and `removable_storage_blocked(employee_id)` is true, blocked or not, the API SHALL write a backend-only tamper event `phone_file_access` with `detail` `{ name, manufacturer, blocked }` and send it as alerts are sent. While one is unresolved for that device, further phones MUST add to its `repeat_count` instead. Agents MUST NOT send `phone_file_access` (`422`).

#### Scenario: An Android phone in file sharing on a Mac
- **WHEN** a Mac posts a new connection with `kind` `phone` and `blocked` false and blocking is on for its employee
- **THEN** one `phone_file_access` event is stored for the device with the phone's name and `blocked` false

#### Scenario: A blocked phone still alerts
- **WHEN** the connection has `kind` `phone` and `blocked` true and blocking is on
- **THEN** one `phone_file_access` event is stored with `detail.blocked` true

#### Scenario: Plugged in again before an admin resolves it
- **WHEN** the same computer posts another phone connection while that event is unresolved
- **THEN** no second event is stored and its `repeat_count` goes up by one

#### Scenario: Blocking is off
- **WHEN** blocking is off for the employee
- **THEN** no `phone_file_access` event is stored
