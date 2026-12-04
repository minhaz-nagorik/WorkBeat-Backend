## MODIFIED Requirements

### Requirement: The admin and the employee's manager see a range of days
<!-- source: PRD "Permission matrix" · PRD "Screenshots" · Plan-v3.5 §4.4 "Reports and data lifecycle" · B19 -->
`GET /v1/employees/:id/screenshots?from=&to=` SHALL return, for a `company_admin` or the employee's manager, the employee's `uploaded` screenshots captured from `from` through `to` in the company's `timezone`, newest first, each with `id`, `captured_at`, `device_id`, the device's `hostname`, `view_url`, `download_url` and `expires_at`. `pending` screenshots MUST NOT be listed.

#### Scenario: A manager opens their report's screenshots
- **WHEN** a manager requests a range for an employee on their team
- **THEN** that range's uploaded screenshots are returned newest first with signed view URLs

#### Scenario: A device changed hands by release
- **WHEN** a device bound to employee A was released at noon and set up again for employee B
- **THEN** A's timeline for that day holds only screenshots with `employee_id` A and B's only those with `employee_id` B

#### Scenario: A deleted employee
- **WHEN** a company admin asks for the screenshots of a deleted employee
- **THEN** the response is `404` with `code` `NOT_FOUND`

#### Scenario: A day with only pending screenshots
- **WHEN** every screenshot of the day is still `pending`
- **THEN** the response has an empty list and issues no signed URL
