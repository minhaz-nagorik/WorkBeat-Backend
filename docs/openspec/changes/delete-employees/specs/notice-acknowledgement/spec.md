## MODIFIED Requirements

### Requirement: The company admin lists an employee's acknowledgements
<!-- source: D25 · Plan-v3.5 §4.5 "Employees" -->
`GET /v1/employees/:id/notice-acknowledgements` SHALL return, for a `company_admin`, every acknowledgement of that employee with `device_id`, the device's `hostname`, `notice_version`, `acknowledged_at` and `received_at`, newest first. Any other role MUST get `403 FORBIDDEN`; an employee of another company MUST get `404 NOT_FOUND`.

#### Scenario: A manager asks for acknowledgements
- **WHEN** a manager calls the route for an employee on their team
- **THEN** the response is `403 FORBIDDEN`

#### Scenario: A deleted employee
- **WHEN** a company admin asks for the acknowledgements of a deleted employee
- **THEN** the response is `404 NOT_FOUND`, because the acknowledgements were deleted with them

#### Scenario: An IT admin asks for acknowledgements
- **WHEN** an `it_admin` calls the route
- **THEN** the response is `403 FORBIDDEN`

#### Scenario: An admin asks for another company's employee
- **WHEN** a company admin passes the ID of another company's employee
- **THEN** the response is `404 NOT_FOUND`
