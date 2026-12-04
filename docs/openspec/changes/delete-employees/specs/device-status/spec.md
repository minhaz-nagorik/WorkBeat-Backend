## MODIFIED Requirements

### Requirement: Admins and IT list the company's devices
<!-- source: Plan-v3.5 §4.5 "Devices" · PRD "Permission matrix" -->
`GET /v1/devices` SHALL return, for a `company_admin` or `it_admin`, the company's devices with `id`, `hostname`, `os`, `os_version`, `arch`, `agent_version`, employee `id` and `name`, `status`, `badges` and `last_heartbeat_at`, filterable by `status`, `badge`, `os` and `employee_id`. `GET /v1/devices/:id` SHALL add `helper_status`, `browser_access`, `permissions` and `health`. A `manager` MUST get `403 FORBIDDEN`.

#### Scenario: IT filters offline devices
- **WHEN** an IT admin calls `GET /v1/devices?status=offline`
- **THEN** only the company's offline devices are returned

#### Scenario: A deleted employee's devices
- **WHEN** an employee is deleted
- **THEN** their devices, released by the delete, are no longer listed

#### Scenario: A filter by another company's employee
- **WHEN** an IT admin filters by an `employee_id` of another company
- **THEN** the response is `200` with an empty list

#### Scenario: A manager opens the device list
- **WHEN** a manager calls `GET /v1/devices`
- **THEN** the response is `403 FORBIDDEN`
