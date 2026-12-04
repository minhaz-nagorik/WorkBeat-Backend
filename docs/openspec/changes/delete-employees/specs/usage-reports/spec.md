## REMOVED Requirements

### Requirement: Totals leave out archived employees
**Reason**: A deleted employee's rows are gone, so no report counts them; there are no archived employees.
**Migration**: None. Past totals no longer include deleted employees.

## MODIFIED Requirements

### Requirement: Only company admins and managers read reports
<!-- source: D41 · B2 · B12 · PRD "Users and roles" -->
`GET /v1/reports/apps`, `/reports/websites`, `/reports/activity` and `/reports/productivity` SHALL run in `tenant` scope for `company_admin` (every employee) and `manager` (only employees whose `manager_user_id` is the caller). `it_admin` and `super_admin` MUST get `403 FORBIDDEN`, and staff scope MUST never read an activity table.

#### Scenario: An IT admin opens a report
- **WHEN** an `it_admin` calls `GET /v1/reports/apps`
- **THEN** the response is `403` with `code` `FORBIDDEN`
- **AND** no activity table is queried

#### Scenario: A manager asks for an employee outside the team
- **WHEN** a manager calls a report with `employee_id` of an employee managed by someone else
- **THEN** the response is `404` with `code` `NOT_FOUND`

#### Scenario: Two companies report in parallel
- **WHEN** admins of two companies read reports at the same time
- **THEN** each response holds only rows of the caller's company

#### Scenario: A manager with no team
- **WHEN** a manager with no assigned employee calls `GET /v1/reports/activity`
- **THEN** the response is `200` with zero totals

#### Scenario: A deleted employee
- **WHEN** a company admin calls a report with `employee_id` of a deleted employee
- **THEN** the response is `404` with `code` `NOT_FOUND`
