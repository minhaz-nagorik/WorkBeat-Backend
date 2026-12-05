## MODIFIED Requirements

### Requirement: Each list has its own columns
<!-- source: product owner 5 Dec 2026 · A20 -->
Productivity rules SHALL take `type` (`app` or `website`), app or website, `count as` (`productive`, `neutral` or `unproductive`) and an optional department. Blocked websites SHALL take a website, an optional reason and an optional department, whole websites only, as the single add (A20). Blocked-website lines for one website MUST all have a department or all have none, and MUST NOT mix with that website's existing rules (`scope_mixed`). A department no employee has MUST be reported by `/check` as the warning `department_unknown`, which does not stop the import. Private sites SHALL take a website; a site WorkBeat already keeps private is invalid with `private_already`.

#### Scenario: A department rule
- **WHEN** a productivity line is `website,youtube.com,unproductive,Sales`
- **THEN** the rule applies to the Sales department only

#### Scenario: A department block
- **WHEN** a blocked-website line is `facebook.com,Social media,Sales`
- **THEN** the site is blocked for the Sales department only

#### Scenario: A mixed scope
- **WHEN** one line blocks `facebook.com` for the company and another for Sales
- **THEN** both lines are invalid with `scope_mixed` and nothing is added
