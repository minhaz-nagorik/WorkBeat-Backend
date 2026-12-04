## ADDED Requirements

### Requirement: Deleting an employee removes everything about them
<!-- source: product owner 5 Dec 2026 -->
`DELETE /v1/employees/:id` from a user with `employees.edit` SHALL delete the employee and answer `204`. The database MUST remove every row that names the employee through `ON DELETE CASCADE`: monitoring settings, pauses, enrollment tokens, activity, usage summaries, screenshots, notice acknowledgements and alerts. Screenshot files MUST be removed from storage by the cleanup job. The employee's email MUST be free at once.

#### Scenario: Delete an employee
- **WHEN** a company admin deletes an employee who has activity and screenshots
- **THEN** the response is `204`, `GET /v1/employees/:id` answers `404`, and no row of theirs is left

#### Scenario: Delete twice
- **WHEN** an admin deletes an employee who is already deleted
- **THEN** the response is `404`

#### Scenario: The email is free
- **WHEN** an employee is deleted and an admin adds a new employee with the same email
- **THEN** the response is `201`

#### Scenario: Without the permission
- **WHEN** a user without `employees.edit` deletes an employee
- **THEN** the response is `403`

### Requirement: Deleting an employee releases their devices
<!-- source: product owner 5 Dec 2026 -->
Before the employee row goes, every device of the employee with `released_at` NULL SHALL be released as `POST /v1/devices/:id/release` does. The device rows MUST stay, released and without an employee, and appear in no device list. Their agents MUST get `401 DEVICE_RELEASED` on every route but the uninstall, with `upload_until` equal to `released_at`.

#### Scenario: An employee with a live computer
- **WHEN** an admin deletes an employee whose computer is enrolled and not released
- **THEN** the response is `204` and the computer's next heartbeat gets `401 DEVICE_RELEASED` with `upload_until` equal to `released_at`

#### Scenario: A late upload
- **WHEN** that computer then posts an activity batch
- **THEN** the response is `401 DEVICE_RELEASED` and nothing is stored

#### Scenario: Uninstall after the delete
- **WHEN** the uninstaller runs on that computer
- **THEN** `POST /v1/agents/uninstall` answers `204`

## REMOVED Requirements

### Requirement: Removing an employee archives them
**Reason**: Archive is replaced by delete (product owner, 5 Dec 2026).
**Migration**: `DELETE /v1/employees/:id` now deletes; employees archived before 0028 are deleted by it.

### Requirement: An archived employee is restored
**Reason**: Nothing is archived any more; a returning employee is added again.
**Migration**: `POST /v1/employees/:id/restore` is gone and answers `404`.

### Requirement: An archived employee is read-only
**Reason**: There are no archived employees.
**Migration**: None.

## MODIFIED Requirements

### Requirement: Company admins add and edit employees
<!-- source: PRD "Permission matrix" · Plan-v3.5 §4.4 "Employees and devices" -->
`POST /v1/employees` and `PATCH /v1/employees/:id` SHALL accept `name` (required, non-empty), `email` (required, a valid address; `PATCH` may leave it out but MUST NOT clear it), `department` and `manager_user_id`, and only from a `company_admin`; any other role MUST get `403 FORBIDDEN`. An `email` already held by another employee of the company MUST return `409 CONFLICT`. The employee MUST be written in the caller's company.

#### Scenario: An admin adds an employee
- **WHEN** a company admin posts `{ "name": "Ana Silva", "email": "ana@acme.com" }`
- **THEN** the response is `201` with the employee's `id`
- **AND** an `employees` row exists in the admin's company

#### Scenario: An IT admin tries to edit an employee
- **WHEN** an `it_admin` sends `PATCH /v1/employees/:id`
- **THEN** the response is `403` with `code` `FORBIDDEN` and nothing is written

#### Scenario: A duplicate email
- **WHEN** an admin adds an employee with the email of an existing employee
- **THEN** the response is `409` with `code` `CONFLICT`

#### Scenario: An email that differs only in case
- **WHEN** an admin adds `Ana@Acme.com` while an employee holds `ana@acme.com`
- **THEN** the response is `409` with `code` `CONFLICT`

#### Scenario: Two admins add the same email at once
- **WHEN** two `POST /v1/employees` with the same email are handled concurrently
- **THEN** one gets `201` and the other `409 CONFLICT`, and one row exists

#### Scenario: A name of only spaces
- **WHEN** an admin posts `{ "name": "   " }`
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` naming `name`

#### Scenario: An employee without an email
- **WHEN** an admin adds an employee with no `email`, or clears the email of an existing one
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` naming `email` and nothing is written

#### Scenario: A company_id in the body
- **WHEN** a company A admin posts an employee with `company_id` of company B
- **THEN** the employee is written in company A

### Requirement: The directory is readable per role
<!-- source: PRD "Permission matrix" · B12 · Plan-v3.5 §4.4 "Manager scoping" -->
`GET /v1/employees` and `GET /v1/employees/:id` SHALL return `id`, `name`, `email`, `department`, `manager_user_id` to a `company_admin`, only `id`, `name`, `email` and `department` to an `it_admin` (B18), for every employee of their company, and to a `manager` only for their own team (`manager-teams`). An employee of another company MUST return `404 NOT_FOUND`.

#### Scenario: An IT admin lists employees
- **WHEN** an `it_admin` calls `GET /v1/employees`
- **THEN** every employee of their company is returned with `id`, `name`, `email` and `department` only

#### Scenario: Another company's employee
- **WHEN** a company admin requests `GET /v1/employees/:id` with an employee ID of another company
- **THEN** the response is `404` with `code` `NOT_FOUND`

#### Scenario: A manager with no team
- **WHEN** a manager with no assigned employee calls `GET /v1/employees`
- **THEN** the response is `200` with an empty list

### Requirement: Employees are imported from CSV
<!-- source: PRD "Permission matrix" · Plan-v3.5 §4.4 "Employees and devices" -->
`POST /v1/employees/import` SHALL accept from a user with `employees.edit` a CSV with the columns `name, email, department, manager email`, with or without a header row, of at most 500 data rows. A valid file MUST create one employee per row and return `201 { created }`.

#### Scenario: A file with a header row
- **WHEN** an admin imports a valid file with a header row and three rows
- **THEN** three employees are created and the response is `{ "data": { "created": 3 } }`

#### Scenario: An existing employee's email
- **WHEN** a row's email matches an employee of the company
- **THEN** the response is `422 VALIDATION_FAILED` naming that line with the reason `email_exists`, and no employee is created

#### Scenario: A manager email that is not a manager
- **WHEN** a row's `manager email` belongs to no `manager` of the company
- **THEN** the row is reported as invalid

#### Scenario: A file saved by Excel
- **WHEN** a file starts with a UTF-8 BOM and uses CRLF line endings
- **THEN** it is parsed the same as a plain UTF-8 file with LF endings and the BOM is not part of the first name

#### Scenario: A quoted field with a comma
- **WHEN** a row's name is `"Silva, Ana"`
- **THEN** the employee's `name` is `Silva, Ana`

#### Scenario: The same file imported twice at once
- **WHEN** two imports of one file are handled concurrently
- **THEN** each email exists once and the second import fails with nothing written

### Requirement: An invalid import writes nothing
<!-- source: B9 · PRD "Permission matrix" -->
An import with any invalid row SHALL return `422 VALIDATION_FAILED` with `lines` and `invalid: [{ line, reasons }]`, and MUST create no employee. Reasons: `name_required`, `email_invalid`, `email_repeated` (twice in the file), `email_exists`, `manager_unknown`. Over 500 rows MUST return `413 PAYLOAD_TOO_LARGE`.

#### Scenario: One row has no name
- **WHEN** an admin imports 100 rows and row 57 has no name
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` naming line 57
- **AND** no employee is created

#### Scenario: Duplicate emails inside the file
- **WHEN** lines 4 and 9 hold `ana@acme.com` and `ANA@acme.com`
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` naming lines 4 and 9

#### Scenario: An unknown manager email
- **WHEN** line 12's `manager email` matches no enabled `manager` of the company
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` naming line 12 and no employee is created

#### Scenario: An empty file
- **WHEN** a file has no data rows, or only a header row
- **THEN** the response is `422` with `code` `VALIDATION_FAILED`

#### Scenario: Exactly at and one over the row cap
- **WHEN** a valid file has exactly 500 rows
- **THEN** it is imported
- **AND** a file with one more row gets `413` with `code` `PAYLOAD_TOO_LARGE`

### Requirement: An import is checked without writing
<!-- source: product owner 23 Nov 2026 -->
`POST /v1/employees/import/check` SHALL take the same body and limits as the import and return `200 { rows, invalid }` with the reasons the import would give. It MUST write nothing and MUST NOT wait for approval.

#### Scenario: An IT Admin checks a file
- **WHEN** an `it_admin` checks a file whose line 2 has a malformed email
- **THEN** the response is `200` with `invalid` `[{ "line": 2, "reasons": ["email_invalid"] }]`
- **AND** no employee and no pending change is created
