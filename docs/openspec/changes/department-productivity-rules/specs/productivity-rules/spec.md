## ADDED Requirements

### Requirement: A productivity rule may name a department
<!-- source: product owner 30 Nov 2026 -->
`POST /v1/productivity-rules` SHALL accept an optional `department` (1–200 characters after trimming, or `null`). A rule without a department MUST cover every employee of the company; a rule with one MUST cover only employees whose `department` equals it, ignoring case and surrounding spaces. Rules MUST be unique per company, department (none counts as one value), match type and pattern, ignoring case. `GET` and every rule response MUST include `department`.

#### Scenario: A department rule
- **WHEN** a company admin posts `{"match_type": "domain", "pattern": "youtube.com", "category": "productive", "department": "Marketing"}`
- **THEN** the response is `201` with `"department": "Marketing"`

#### Scenario: The same site for the company and a department
- **WHEN** `youtube.com` is unproductive for the company and a rule makes it productive for `Marketing`
- **THEN** both rules exist

#### Scenario: A duplicate in another case
- **WHEN** a rule for `youtube.com` in `Marketing` exists and an admin posts one for `YouTube.com` in ` marketing `
- **THEN** the response is `409 CONFLICT`

#### Scenario: A blank department
- **WHEN** an admin posts `"department": "   "`
- **THEN** the response is `422 VALIDATION_FAILED` naming `department`

### Requirement: An employee's department rule wins
<!-- source: product owner 30 Nov 2026 -->
Reports SHALL categorise each app name or domain per employee: first the rules for the employee's current department, then the company rules; among domain rules of the same kind the longest matching pattern MUST win; with no match the category MUST be `neutral`. Changing an employee's department MUST re-categorise their history in every later report, and no category is stored.

#### Scenario: Marketing watches YouTube
- **WHEN** `youtube.com` is unproductive for the company and productive for `Marketing`, and a Marketing employee and an Engineering employee each spend 1 hour on `www.youtube.com`
- **THEN** the productivity report counts 1 hour productive and 1 hour unproductive

#### Scenario: No department
- **WHEN** an employee has no department
- **THEN** only company rules apply to them

#### Scenario: One name, two categories
- **WHEN** the company-wide websites report covers both employees above
- **THEN** it lists `www.youtube.com` once as productive (1 hour) and once as unproductive (1 hour)
