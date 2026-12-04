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
