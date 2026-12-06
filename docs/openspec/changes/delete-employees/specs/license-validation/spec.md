## MODIFIED Requirements

### Requirement: Step one returns the company and its employees
<!-- source: B8 · D42 · D47 -->
A request with no `employee_id` SHALL return `company_name` and `employees[]` with `id`, `name`, `email` and `department` for every employee of the company, ordered by `name`. It MUST write nothing.

#### Scenario: IT checks the key
- **WHEN** a valid key is sent with no `employee_id`
- **THEN** the response carries the company name and its employees
- **AND** no `enrollment_tokens` row is written

#### Scenario: A company with no employees
- **WHEN** a valid key is sent for a company that has no employee
- **THEN** the response is `200` with `employees` an empty array

### Requirement: Step two issues a single-use token for the picked employee
<!-- source: B8 · D26 · D43 · D47 · Plan-v3.5 §5.3 -->
A request with `employee_id` SHALL, when it names an employee of the company, write one `enrollment_tokens` row with `license_id`, `employee_id`, `token_hash` (SHA-256 of a random token) and `expires_at` = now + 24 h, and return the token and `expires_at` once. Any other `employee_id` MUST return `404 EMPLOYEE_NOT_FOUND`.

#### Scenario: IT picks an employee
- **WHEN** a valid key is sent with an employee's `employee_id`
- **THEN** the response carries `enrollment_token` and `expires_at` 24 hours later
- **AND** only the token's SHA-256 is stored

#### Scenario: An unknown employee
- **WHEN** the `employee_id` is deleted or belongs to another company
- **THEN** the response is `404` with `code` `EMPLOYEE_NOT_FOUND` and no token is written

#### Scenario: Step two called twice for the same employee
- **WHEN** step 2 is called twice for one employee, for example after a lost response
- **THEN** two `enrollment_tokens` rows exist with different `token_hash` values
- **AND** both stay usable until each is used once or expires, and neither call revokes the other

#### Scenario: The employee is deleted between the two steps
- **WHEN** step 1 listed an employee and an admin deleted them before step 2
- **THEN** step 2 gets `404` with `code` `EMPLOYEE_NOT_FOUND` and no token is written
