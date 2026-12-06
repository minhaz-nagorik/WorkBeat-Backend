## MODIFIED Requirements

### Requirement: A manager reads only their own team
<!-- source: B12 · Plan-v3.5 §4.4 "Manager scoping" · PRD "API surface" -->
For a `manager`, every employee read in this change SHALL be limited to employees whose `manager_user_id` is that user. An employee outside the team MUST return `404 NOT_FOUND`, the same as an unknown ID. Reads in later changes (reports, screenshots, alerts) MUST apply the same filter.

#### Scenario: A manager lists employees
- **WHEN** a manager with three assigned employees calls `GET /v1/employees`
- **THEN** exactly those three are returned

#### Scenario: A manager opens another team's employee
- **WHEN** a manager requests `GET /v1/employees/:id/pauses` for an employee assigned to another manager
- **THEN** the response is `404` with `code` `NOT_FOUND`

#### Scenario: An employee moves to another team
- **WHEN** an admin moves an employee from manager M1 to M2
- **THEN** M1's next read of that employee answers `404 NOT_FOUND` and M2's answers `200`
