## MODIFIED Requirements

### Requirement: The device belongs to the token's employee
<!-- source: D47 · B8 -->
The enrolled device's `employee_id` SHALL be the token's `employee_id`. A body `employee_id` that differs MUST return `422 VALIDATION_FAILED`. When the token's employee has been deleted since, the token is deleted with them and the API MUST return `404 ENROLLMENT_TOKEN_INVALID`.

#### Scenario: A config file edited to another employee
- **WHEN** the body's `employee_id` differs from the token's
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` and no device is written

#### Scenario: No employee_id in the body
- **WHEN** an enroll request omits `employee_id`
- **THEN** the device is enrolled with the token's `employee_id`

#### Scenario: The employee is deleted between validation and enrollment
- **WHEN** a token was issued for an employee who was deleted before the agent enrolled
- **THEN** the response is `404` with `code` `ENROLLMENT_TOKEN_INVALID`
- **AND** no device is written
