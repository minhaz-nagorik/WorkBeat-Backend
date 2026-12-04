## ADDED Requirements

### Requirement: Every field of a productivity rule can be edited
<!-- source: product owner 4 Dec 2026 -->
`PATCH /v1/productivity-rules/:id` SHALL accept `match_type`, `pattern`, `category` and `department`, each optional, with at least one present. An omitted field MUST keep its value. The resulting rule MUST pass the same checks as `POST /v1/productivity-rules`, uniqueness included. Reports MUST categorise history by the rule as edited.

#### Scenario: Change the pattern
- **WHEN** a lone company admin patches a rule for `youtube.com` with `{"pattern": "YouTube.com"}`
- **THEN** the response is `200` with `"pattern": "youtube.com"` and the other fields unchanged

#### Scenario: Move a rule to a department
- **WHEN** a company admin patches a company-wide rule with `{"department": "Marketing"}`
- **THEN** the rule covers only Marketing employees

#### Scenario: App to domain with an app name
- **WHEN** a rule for app `Slack` is patched with `{"match_type": "domain"}`
- **THEN** the response is `422 VALIDATION_FAILED` naming `pattern`

#### Scenario: An edit that duplicates another rule
- **WHEN** company-wide rules exist for `a.example` and `b.example` and the second is patched with `{"pattern": "A.example"}`
- **THEN** the response is `409 CONFLICT`

#### Scenario: An empty body
- **WHEN** an admin patches a rule with `{}`
- **THEN** the response is `422 VALIDATION_FAILED`

### Requirement: An edit goes through change approval
<!-- source: product owner 4 Dec 2026 -->
An edit of a productivity rule SHALL wait for approval exactly like its create and delete (`change-approvals`): a member's edit, or a Company Admin's while another Company Admin exists, MUST be stored as a pending change; a lone Company Admin's edit MUST apply at once.

#### Scenario: A member's edit waits for approval
- **WHEN** a member with `policy.edit` patches a rule's pattern
- **THEN** the response is `202` with a pending change, and the rule is unchanged until a Company Admin approves it
