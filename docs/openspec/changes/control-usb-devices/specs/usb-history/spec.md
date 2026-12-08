## Purpose

USB history in the console: every connection of the company, connected now or ended, by employee, by
computer or by physical USB device, with the scoping every employee view has.

## ADDED Requirements

### Requirement: Connections are listed newest first
<!-- source: owner 8 Dec 2026 · process-tamper-alerts -->
`GET /v1/usb-connections` SHALL require `devices.view` and return the company's connections, newest `connected_at` first, 50 per page with `next_cursor`, each with `id`, `device_id`, `hostname`, `os`, `employee_id`, `employee_name`, `bus`, `kind`, `vendor_id`, `product_id`, `name`, `manufacturer`, `serial`, `usb_key`, `connected_at`, `connected_exact`, `removed_at`, `removed_exact`, `duration_seconds` and `blocked`.

#### Scenario: A stick that is still in
- **WHEN** a connection has no `removed_at`
- **THEN** it is listed with `removed_at`, `removed_exact` and `duration_seconds` null

#### Scenario: A second page
- **WHEN** a company has 51 connections
- **THEN** the first page has 50 and a `next_cursor`, and that cursor returns the last one with `next_cursor` null

### Requirement: Numbered pages
<!-- source: owner 8 Dec 2026 -->
The route SHALL accept `limit` (1 to 100, default 50) and `offset` (0 or more) and MUST return `total`, the number of connections matching the filters. A `limit` or `offset` that is not a whole number in range MUST answer `422 VALIDATION_FAILED`.

#### Scenario: Page three of ten a page
- **WHEN** a company has 27 connections and the call is `limit=10&offset=20`
- **THEN** it returns the 7 oldest connections and `total` 27

### Requirement: The list is filtered and scoped
<!-- source: owner 8 Dec 2026 · custom-roles-and-maker-checker -->
The route SHALL filter by `employee_id`, `device_id`, `usb_key`, `kind` (repeatable), `state` (`open` or `closed`), `from` and `to` on `connected_at`, and `q` over name, manufacturer, serial, hostname and employee name. A team-only user MUST see only their team's employees. A bad `state`, date or cursor MUST answer `422 VALIDATION_FAILED`.

#### Scenario: Connected now
- **WHEN** an admin calls `GET /v1/usb-connections?state=open`
- **THEN** only connections with `removed_at` null are returned

#### Scenario: One physical stick
- **WHEN** an admin filters by `usb_key` `0781:5581:4C53…`
- **THEN** every connection of that device on any computer of the company is returned

#### Scenario: A team lead
- **WHEN** a user whose role is team-only lists connections
- **THEN** only connections of employees they manage are returned
