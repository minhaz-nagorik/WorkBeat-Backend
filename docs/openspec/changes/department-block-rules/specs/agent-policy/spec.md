## ADDED Requirements

### Requirement: Block rules are resolved for the device's employee
<!-- source: product owner 5 Dec 2026 · backend `block-rules` -->
`block_rules[]` SHALL be the company's rules without a department plus the rules whose department equals the device's employee's `department`, ignoring case and surrounding spaces. An employee with no department MUST receive only the company rules. Each rule MUST be sent with `id`, `type`, `pattern` and `reason` only; `department` MUST NOT be sent.

#### Scenario: Two departments
- **WHEN** `facebook.com` is blocked for Sales, and employee A is in Sales and employee B in Engineering
- **THEN** A's devices receive `facebook.com` and B's do not

#### Scenario: Company and department rules
- **WHEN** `bet365.com` is blocked for the company and `facebook.com` for ` sales `, and employee A's department is `Sales`
- **THEN** A's devices receive both rules

#### Scenario: No department
- **WHEN** an employee has no department
- **THEN** their devices receive only the company rules

## MODIFIED Requirements

### Requirement: Company-wide fields come from the company
<!-- source: D4 · D15 · D19 · D25 · D39 · Plan-v3.5 §4.4 "Monitoring policy" -->
`sensitive_domains` (as pattern strings) SHALL be the company's rows, and `block_rules` as `block-rules` resolves them for the device's employee. `idle_threshold_seconds`, `uninstall_token_hash` and `collection_notice` MUST be its `companies` columns. `min_agent_version` MUST be the effective minimum defined by `distribute-agents` (`agent-releases`): the greater of `companies.min_agent_version` and the platform's global minimum. `update_package_url` and `update_package_sha256` MUST be as `distribute-agents` sets them, else null.

#### Scenario: The company minimum is older than the global one
- **WHEN** the company's minimum is `1.2.0` and the newest macOS agent release has `min_supported` `1.4.0`
- **THEN** a Mac receives `min_agent_version` `1.4.0`

#### Scenario: The newest release was withdrawn
- **WHEN** the newest macOS agent release, with `min_supported` `1.5.0`, has `withdrawn_at` set and the one before has `1.4.0`
- **THEN** a Mac receives `min_agent_version` `1.4.0`

#### Scenario: Another company's rules
- **WHEN** company B blocks `games.example` and company A does not
- **THEN** no device of company A receives that rule
