## ADDED Requirements

### Requirement: An employee has a list of departments
<!-- source: product owner 9 Dec 2026 -->
`employees.departments` SHALL be a list of 0–50 free-text names, each 1–200 characters after trimming, none repeated ignoring case. `GET`, `POST` and `PATCH /v1/employees` MUST read and write `departments` as an array in the order given; an empty array means no department. Migration 0034 MUST make each employee's old `department` their first and only one.

#### Scenario: Two departments
- **WHEN** an admin saves an employee with `departments` `["Sales", "Design"]`
- **THEN** the employee is returned with `departments` `["Sales", "Design"]`

#### Scenario: A repeat in another case
- **WHEN** an admin sends `departments` `["Sales", " sales "]`
- **THEN** the employee is saved with `departments` `["Sales"]`

#### Scenario: Existing data
- **WHEN** migration 0034 runs on an employee whose department was `Sales`
- **THEN** their `departments` is `["Sales"]`

### Requirement: The employee CSV lists several departments
<!-- source: product owner 9 Dec 2026 -->
The employee import SHALL read the cells after the email as departments separated by commas, quoted or not. When there are more than four cells, or the last cell contains `@`, the last cell containing `@` MUST be the manager email and the cells between the email and it departments. A department name containing `@` is therefore read as the manager.

#### Scenario: Quoted list
- **WHEN** a line is `Sara,sara@x.com,"Sales, Design",boss@x.com`
- **THEN** Sara is imported with `departments` `["Sales", "Design"]` and manager boss@x.com

#### Scenario: Unquoted list
- **WHEN** a line is `Sara,sara@x.com,Sales,Design,boss@x.com`
- **THEN** Sara is imported with `departments` `["Sales", "Design"]` and manager boss@x.com

#### Scenario: Unquoted list, no manager
- **WHEN** a line is `Sara,sara@x.com,Sales,Design`
- **THEN** Sara is imported with `departments` `["Sales", "Design"]` and no manager

### Requirement: Department policies follow every department of the person
<!-- source: product owner 9 Dec 2026 · owner 8 Dec 2026 -->
For a person in several departments: a productivity category SHALL come from a department rule of any of their departments before a company rule; among those a longer domain match MUST win, then productive before neutral before unproductive. A department block rule MUST reach their agent only when every one of their departments blocks the same site, once per site. "Can use dev devices" and a department storage setting MUST follow an allowing department. A change to an employee's departments MUST raise their policy version.

#### Scenario: Productive wins
- **WHEN** Slack is productive for Sales and unproductive for Design and Sara is in both
- **THEN** Sara's Slack time counts as productive

#### Scenario: Block only in one department
- **WHEN** games.example is blocked for Sales only and Sara is in Sales and Design
- **THEN** Sara's policy does not block games.example

#### Scenario: Block in both
- **WHEN** games.example is blocked for Sales and for Design and Sara is in both
- **THEN** Sara's policy blocks games.example once

#### Scenario: Dev devices
- **WHEN** Dev allows dev devices and Sara is in Sales and Dev
- **THEN** Sara's policy has `allow_dev_devices` true

### Requirement: Reports filter by any of a person's departments
<!-- source: product owner 9 Dec 2026 -->
A report or export with `department` SHALL cover every employee who has that department, ignoring case and surrounding spaces, with all their time. A person in two departments MUST appear in full under each.

#### Scenario: Both filters
- **WHEN** Sara is in Sales and Design and the overview is filtered by Sales, then by Design
- **THEN** Sara's full time is in both

### Requirement: The agent contract does not change
<!-- source: agent-contract.md -->
The compiled agent policy SHALL keep its shape. The install picker's `employees[].department` MUST stay a string: the person's departments joined with `, `, or null when there are none.

#### Scenario: Install picker
- **WHEN** the installer lists employees and Sara is in Sales and Design
- **THEN** Sara's `department` is `Sales, Design`
