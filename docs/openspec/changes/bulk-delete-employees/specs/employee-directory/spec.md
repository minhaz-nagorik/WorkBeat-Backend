## ADDED Requirements

### Requirement: Several employees are deleted in one request
<!-- source: product owner 5 Dec 2026 -->
`POST /v1/employees/delete` SHALL accept from a user with `employees.edit` a body `{ ids }` of 1 to 5000 employee IDs, delete them all in one transaction and return `200 { deleted }`. A repeated ID MUST count once. A member's request MUST wait for approval as one change naming every employee in it. There is no route that deletes a single employee: one is deleted with a one-ID list.

#### Scenario: Two employees, one with a computer
- **WHEN** an admin deletes Ana, who has a live computer, and Bo together
- **THEN** the response is `200` with `deleted` 2, Ana's computer is released, and both employees and their history are gone

#### Scenario: A member deletes three employees
- **WHEN** a member with `employees.edit` deletes three employees while another Company Admin exists
- **THEN** one pending change is stored whose summary names all three, and nobody is deleted until it is approved

### Requirement: A bulk delete is all or nothing
<!-- source: product owner 5 Dec 2026 -->
If any ID is unknown, of another company or outside a team-only caller's team, `POST /v1/employees/delete` SHALL return `404 NOT_FOUND` and MUST delete nothing. An empty list or more than 5000 IDs MUST return `422 VALIDATION_FAILED`.

#### Scenario: One unknown ID
- **WHEN** the IDs are Ana's and one that matches no employee
- **THEN** the response is `404` with `code` `NOT_FOUND` and Ana is not deleted

#### Scenario: An empty list
- **WHEN** `ids` is empty
- **THEN** the response is `422` with `code` `VALIDATION_FAILED`

## MODIFIED Requirements

### Requirement: Deleting an employee removes everything about them
<!-- source: product owner 5 Dec 2026 -->
`POST /v1/employees/delete` from a user with `employees.edit` SHALL delete the listed employees. The database MUST remove every row that names a deleted employee through `ON DELETE CASCADE`: monitoring settings, pauses, enrollment tokens, activity, usage summaries, screenshots, notice acknowledgements and alerts. Screenshot files MUST be removed from storage by the cleanup job. The employee's email MUST be free at once.

#### Scenario: Delete an employee
- **WHEN** a company admin deletes an employee who has activity and screenshots
- **THEN** the response is `200`, `GET /v1/employees/:id` answers `404`, and no row of theirs is left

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
- **THEN** the response is `200` and the computer's next heartbeat gets `401 DEVICE_RELEASED` with `upload_until` equal to `released_at`

#### Scenario: A late upload
- **WHEN** that computer then posts an activity batch
- **THEN** the response is `401 DEVICE_RELEASED` and nothing is stored

#### Scenario: Uninstall after the delete
- **WHEN** the uninstaller runs on that computer
- **THEN** `POST /v1/agents/uninstall` answers `204`
