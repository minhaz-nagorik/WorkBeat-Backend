## Purpose

Removable storage blocking: the company switch, department overrides and employee override, how they
resolve into the one boolean each agent receives, and the routes that change them.

## ADDED Requirements

### Requirement: The policy carries the resolved switch
<!-- source: B44 · owner 8 Dec 2026 -->
`GET /v1/agents/policy` and the policy stream SHALL always send `block_removable_storage`: the employee's `block_removable_storage` when not null, else the override for their department (ignoring case and surrounding spaces), else `companies.block_removable_storage`, which MUST default to true.

#### Scenario: A new company
- **WHEN** a device of a company that never changed the setting fetches its policy
- **THEN** `block_removable_storage` is true

#### Scenario: Design may use storage
- **WHEN** the company blocks, ` design ` is overridden to allow, and the employee is in `Design` with no override
- **THEN** the policy has `block_removable_storage` false

#### Scenario: One employee is blocked anyway
- **WHEN** that employee's `block_removable_storage` is true
- **THEN** the policy has `block_removable_storage` true

### Requirement: Every change reaches the agents it affects
<!-- source: B44 · B5 · B32 -->
A change of `companies.block_removable_storage` SHALL raise the company's `policy_version`. Adding, changing or removing a department override MUST raise the `policy_version` of that department's employees only. A change of an employee's override MUST raise that employee's `policy_version`.

#### Scenario: Sales gets an override
- **WHEN** an override for Sales is added
- **THEN** Sales employees' policy version rises and Design employees' does not

### Requirement: The company and department levels are read and replaced together
<!-- source: B44 · custom-roles-and-maker-checker -->
`GET /v1/policy/removable-storage` SHALL require `policy.view` and return `{ company, departments: [{ department, block }] }`. `PUT` SHALL require `policy.edit`, accept optional `company` and optional `departments` (the full list, replacing the stored one) and answer the same shape. A department listed twice ignoring case MUST answer `422`. A member's `PUT` MUST become a pending change of resource `removable_storage`.

#### Scenario: Allow storage for Design
- **WHEN** an admin puts `{ "departments": [{ "department": "Design", "block": false }] }`
- **THEN** the response lists Design allowed, the company value is unchanged, and other overrides are gone

#### Scenario: A member asks
- **WHEN** a member with `policy.edit` puts `{ "company": false }`
- **THEN** the response is `202` with a change of resource `removable_storage`, and nothing changes until a Company Admin approves it

### Requirement: The employee level rides the monitoring settings
<!-- source: B44 · owner 8 Dec 2026 -->
`GET /v1/employees/:id/monitoring-settings` SHALL add `block_removable_storage` (`true`, `false` or `null` = follow) and `block_removable_storage_effective`, the value the agent receives. `PUT` SHALL accept `block_removable_storage` `true`, `false` or `null`; when absent the stored value MUST stay.

#### Scenario: Follow the department again
- **WHEN** an admin puts the settings with `block_removable_storage` null
- **THEN** the response has `block_removable_storage` null and `block_removable_storage_effective` the department or company value

### Requirement: Can use dev devices
<!-- source: B49 · owner 8 Dec 2026 -->
The policy SHALL carry `allow_dev_devices`: the employee's `allow_dev_devices`, else their department's, else `false`; there is no company level. A department entry of `PUT /v1/policy/removable-storage` MUST take `block` and `allow_dev_devices`, each a boolean or null, with at least one set (`422` otherwise). The monitoring settings MUST take and return `allow_dev_devices` and `allow_dev_devices_effective`.

#### Scenario: The Dev team may use dev devices
- **WHEN** an admin puts the department `Dev` with `allow_dev_devices` true and `block` null
- **THEN** every Dev employee's next policy has `allow_dev_devices` true and storage still follows the company

#### Scenario: One person is excluded
- **WHEN** a Dev employee's monitoring settings set `allow_dev_devices` false
- **THEN** that employee's policy has `allow_dev_devices` false

#### Scenario: A department with no setting
- **WHEN** a department entry has `block` and `allow_dev_devices` both null
- **THEN** the response is `422` and nothing changes
