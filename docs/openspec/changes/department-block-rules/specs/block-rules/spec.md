## ADDED Requirements

### Requirement: A block rule may apply to chosen departments
<!-- source: product owner 5 Dec 2026 · `department-productivity-rules` -->
`POST /v1/block-rules` SHALL accept an optional `departments`, 1–200 names of 1–200 characters after trimming. Without it one rule with `department` NULL MUST cover the whole company; with it one rule per department MUST be added in one transaction, answering `201` with the rules in the order sent. Rule responses MUST include `department`, matched ignoring case and surrounding spaces.

#### Scenario: Block a site for two departments
- **WHEN** an admin posts `{ "type": "domain", "pattern": "facebook.com", "departments": ["Sales", "Support"] }`
- **THEN** the response is `201` with two rules, one with `department` `Sales` and one with `Support`

#### Scenario: Whole company
- **WHEN** an admin posts a rule with no `departments`
- **THEN** one rule is added with `department` `null`

#### Scenario: A repeated department
- **WHEN** `departments` is `["Sales", " sales "]`
- **THEN** the response is `409 CONFLICT` and nothing is added

#### Scenario: An empty or blank list
- **WHEN** `departments` is `[]` or holds `"   "`
- **THEN** the response is `422 VALIDATION_FAILED` naming `departments`

### Requirement: A site is blocked for the company or for departments, not both
<!-- source: product owner 5 Dec 2026 -->
For one company, `type` and pattern ignoring case, the rules SHALL be either one rule without a department or rules with departments. An add or replace that would mix them, or repeat a department, MUST answer `409 CONFLICT` and change nothing, also when two such requests run at once.

#### Scenario: A department rule for a site the company blocks
- **WHEN** `facebook.com` is blocked for the whole company and an admin blocks it for Sales
- **THEN** the response is `409` with `code` `CONFLICT`

#### Scenario: Two admins at once
- **WHEN** one admin blocks `facebook.com` for the company while another blocks it for Sales
- **THEN** one gets `201` and the other `409`

### Requirement: A site's block rules are replaced or deleted as a group
<!-- source: product owner 5 Dec 2026 · `rules-for-chosen-departments` -->
`POST /v1/block-rules/replace` SHALL take `ids`, 1–200 rules, and an add body. In one transaction it MUST delete those rules and add the new ones, which pass every check of `POST /v1/block-rules`, answering `200` with them. `POST /v1/block-rules/delete` SHALL delete `ids` and answer `200 { deleted }`. An unknown or gone ID MUST give `404`, a clash `409`, and change nothing.

#### Scenario: Add a department to a site
- **WHEN** `facebook.com`'s Sales rule is replaced with `departments` `["Sales", "Support"]`
- **THEN** `facebook.com` is blocked for Sales and Support

#### Scenario: Widen to the whole company
- **WHEN** `facebook.com`'s Sales and Support rules are replaced with no `departments`
- **THEN** one company rule for `facebook.com` remains

#### Scenario: Delete a group
- **WHEN** an admin deletes the IDs of `facebook.com`'s Sales and Support rules
- **THEN** both are gone and the response is `200 { deleted: 2 }`

### Requirement: Changing an employee's department reaches their devices
<!-- source: product owner 5 Dec 2026 · B5 -->
Any change of an employee's `department`, by edit, import or bulk update, SHALL raise that employee's settings `policy_version` in the same transaction, so their devices receive their new department's block rules on the next policy fetch. A change only in case or surrounding spaces MAY leave it unchanged.

#### Scenario: Moved to Sales
- **WHEN** `facebook.com` is blocked for Sales and an admin moves an Engineering employee to Sales
- **THEN** that employee's devices get a higher `policy_version` and their next policy carries `facebook.com`

## MODIFIED Requirements

### Requirement: Admins and IT edit the block list; managers read it
<!-- source: PRD "Permission matrix" · Plan-v3.5 §4.4 "Monitoring policy" · product owner 5 Dec 2026 -->
`POST /v1/block-rules`, `POST /v1/block-rules/replace` and `POST /v1/block-rules/delete` SHALL be accepted from a `company_admin` or `it_admin` and set `created_by` on every rule they add; a `manager` MUST get `403 FORBIDDEN`. `GET /v1/block-rules` MUST return `id`, `type`, `pattern`, `reason`, `department`, `created_at` to all three roles. A duplicate `(department, type, lower(pattern))` MUST return `409 CONFLICT`. Once the console uses the group routes, `PATCH` and `DELETE /v1/block-rules/:id` MUST NOT exist.

#### Scenario: IT blocks a site
- **WHEN** an `it_admin` posts `{ "type": "domain", "pattern": "games.example" }`
- **THEN** the response is `202` with a pending change, and the rule is listed once a Company Admin approves it

#### Scenario: The same domain in another case
- **WHEN** a `domain` rule `games.example` exists for the company and an admin posts `Games.Example` for the company
- **THEN** the response is `409` with `code` `CONFLICT`

#### Scenario: The same pattern as a domain and as a url rule
- **WHEN** a `domain` rule `games.example` exists and an admin posts a `url` rule `games.example`
- **THEN** the response is `201`

#### Scenario: Two admins add the same rule at once
- **WHEN** two identical creates run concurrently
- **THEN** one gets `201` and the other `409` with `code` `CONFLICT`, and one row exists

#### Scenario: A manager tries to delete rules
- **WHEN** a manager sends `POST /v1/block-rules/delete`
- **THEN** the response is `403` with `code` `FORBIDDEN`

### Requirement: A domain rule is a bare host name
<!-- source: D39 · policy-model.md "Domain matching" -->
A `domain` rule's `pattern` SHALL be stored lower-cased as a valid host name with no scheme, port, path, wildcard or IP address; it covers the domain and every subdomain. Anything else MUST return `422 VALIDATION_FAILED`, on add and on replace.

#### Scenario: A URL entered as a domain
- **WHEN** an admin posts a `domain` rule `https://games.example/play`
- **THEN** the response is `422` with `code` `VALIDATION_FAILED`

#### Scenario: Upper-case input
- **WHEN** an admin posts a `domain` rule `Games.Example`
- **THEN** it is stored as `games.example`

#### Scenario: An IP address
- **WHEN** an admin posts a `domain` rule `10.0.0.1`
- **THEN** the response is `422` with `code` `VALIDATION_FAILED`

#### Scenario: A replace that breaks the type
- **WHEN** an admin replaces a `domain` rule with `pattern` `games.example/play`
- **THEN** the response is `422` with `code` `VALIDATION_FAILED` and the rule is unchanged

### Requirement: Rule IDs stay inside the company
<!-- source: B2 · Plan-v3.5 §6.1 · PRD "Permission matrix" -->
`POST /v1/block-rules/replace` and `POST /v1/block-rules/delete` with any ID that is not a rule of the caller's company, including one already deleted, SHALL return `404 NOT_FOUND` and change nothing; `GET /v1/block-rules` MUST list only the caller's company's rules.

#### Scenario: Another company's rule
- **WHEN** an `it_admin` deletes a rule ID of another company
- **THEN** the response is `404` with `code` `NOT_FOUND` and both companies' `policy_version` are unchanged

#### Scenario: Deleted twice
- **WHEN** an admin deletes a rule that was already deleted
- **THEN** the response is `404` with `code` `NOT_FOUND`
