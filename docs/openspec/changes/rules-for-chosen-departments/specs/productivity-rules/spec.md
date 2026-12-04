## ADDED Requirements

### Requirement: One add can cover several departments
<!-- source: product owner 5 Dec 2026 · `department-productivity-rules` -->
`POST /v1/productivity-rules` SHALL accept `departments`, 1–200 names, instead of `department`. It MUST add one rule per department in one transaction and answer `201` with the rules in the order sent. If any department already has the rule, or a name repeats ignoring case, it MUST answer `409 CONFLICT` and add nothing. A member's add MUST wait for one approval.

#### Scenario: Two departments
- **WHEN** an admin adds Slack as productive with `departments` `["Engineering", "Design"]`
- **THEN** two rules are added, one for Engineering and one for Design

#### Scenario: One department already has the rule
- **WHEN** Engineering already has a Slack rule and the admin adds Slack for Sales and Engineering
- **THEN** the response is `409` and no Sales rule is added

#### Scenario: Both fields
- **WHEN** a request sends both `department` and `departments`, or an empty `departments`
- **THEN** the response is `422 VALIDATION_FAILED`

### Requirement: A group of rules is replaced or deleted in one request
<!-- source: product owner 5 Dec 2026 -->
`POST /v1/productivity-rules/replace` SHALL take `ids`, 1–200 rules, and an add body. In one transaction it MUST delete those rules and add the new ones, answering `200` with them. `POST /v1/productivity-rules/delete` SHALL delete `ids` and answer `200 { deleted }`. An unknown or gone ID MUST give `404`, a clash with another rule `409`, and change nothing. A member's request MUST wait for one approval.

#### Scenario: Change a group's departments
- **WHEN** Slack's productive rules for Engineering and Design are replaced with Engineering and Support
- **THEN** Slack is productive for Engineering and Support, and Design has no Slack rule

#### Scenario: A clash
- **WHEN** a replace would add a Sales rule and Sales already has its own Slack rule outside `ids`
- **THEN** the response is `409` and the group is unchanged

#### Scenario: Delete a group
- **WHEN** an admin deletes the IDs of Slack's Engineering and Support rules
- **THEN** both rules are gone and the response is `200 { deleted: 2 }`

## MODIFIED Requirements

### Requirement: Company admins edit productivity rules; managers read them
<!-- source: PRD "Permission matrix" · product owner 5 Dec 2026 -->
`POST /v1/productivity-rules`, `POST /v1/productivity-rules/replace` and `POST /v1/productivity-rules/delete` SHALL be accepted only from a `company_admin`. `GET /v1/productivity-rules` MUST return `id`, `match_type`, `pattern`, `category` to a `company_admin` and a `manager`. An `it_admin` MUST get `403 FORBIDDEN` on every route here. `PATCH` and `DELETE /v1/productivity-rules/:id` MUST NOT exist.

#### Scenario: An admin marks a site unproductive
- **WHEN** an admin posts `{ "match_type": "domain", "pattern": "news.example", "category": "unproductive" }`
- **THEN** the response is `201` and the rule is listed

#### Scenario: An IT admin lists rules
- **WHEN** an `it_admin` calls `GET /v1/productivity-rules`
- **THEN** the response is `403` with `code` `FORBIDDEN`

#### Scenario: A manager tries to change a rule
- **WHEN** a manager sends `POST /v1/productivity-rules/replace`
- **THEN** the response is `403` with `code` `FORBIDDEN` and the rule is unchanged

#### Scenario: The single-rule edit is gone
- **WHEN** an admin sends `PATCH /v1/productivity-rules/:id`
- **THEN** the response is `404` and nothing changes

### Requirement: Productivity-rule IDs stay inside the company
<!-- source: B2 · Plan-v3.5 §6.1 -->
`POST /v1/productivity-rules/replace` and `POST /v1/productivity-rules/delete` with any ID that is not a rule of the caller's company, including one already deleted, SHALL return `404 NOT_FOUND` and change nothing.

#### Scenario: Another company's rule
- **WHEN** a company admin replaces a rule ID of another company
- **THEN** the response is `404` with `code` `NOT_FOUND`

### Requirement: Every field of a productivity rule can be edited
<!-- source: product owner 4 Dec 2026 · product owner 5 Dec 2026 -->
`POST /v1/productivity-rules/replace` SHALL set every field: `match_type`, `pattern`, `category` and `department` or `departments`. The new rules MUST pass the same checks as `POST /v1/productivity-rules`, uniqueness included. Reports MUST categorise history by the rules as edited.

#### Scenario: Move a rule to a department
- **WHEN** a company admin replaces a company-wide rule with the same one for `departments` `["Marketing"]`
- **THEN** the rule covers only Marketing employees

#### Scenario: App to domain with an app name
- **WHEN** a rule for app `Slack` is replaced with `match_type` `domain` and `pattern` `Slack`
- **THEN** the response is `422 VALIDATION_FAILED` naming `pattern`

#### Scenario: An edit that duplicates another rule
- **WHEN** company-wide rules exist for `a.example` and `b.example` and the second is replaced with `pattern` `A.example`
- **THEN** the response is `409 CONFLICT`

#### Scenario: A missing field
- **WHEN** an admin sends only `ids`
- **THEN** the response is `422 VALIDATION_FAILED`

### Requirement: An edit goes through change approval
<!-- source: product owner 4 Dec 2026 -->
A replace or group delete of productivity rules SHALL wait for approval exactly like a create (`change-approvals`): a member's request, or a Company Admin's while another Company Admin exists, MUST be stored as one pending change; a lone Company Admin's MUST apply at once.

#### Scenario: A member's edit waits for approval
- **WHEN** a member with `policy.edit` replaces a rule's pattern
- **THEN** the response is `202` with a pending change, and the rule is unchanged until a Company Admin approves it
