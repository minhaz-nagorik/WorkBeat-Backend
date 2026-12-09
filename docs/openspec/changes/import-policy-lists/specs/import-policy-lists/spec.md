## ADDED Requirements

### Requirement: Policy lists are imported from a CSV file
<!-- source: product owner 5 Dec 2026 · backend `employee-directory` import -->
The API SHALL offer `POST /v1/productivity-rules/import`, `POST /v1/block-rules/import` and `POST /v1/sensitive-domains/import`, each with `policy.edit`. The body MUST be `text/csv`, at most 2 MiB and 500 data lines, with an optional header row. An import MUST write every line or none, and answer `201 { created }`. A member's import MUST wait for one approval.

#### Scenario: A clean file
- **WHEN** an admin imports a file whose every line is valid
- **THEN** every entry is added in one transaction and the response is `201` with `created` = the line count

#### Scenario: Too many lines
- **WHEN** the file has 501 data lines
- **THEN** the response is `413 PAYLOAD_TOO_LARGE` and nothing is added

#### Scenario: A member imports
- **WHEN** a member with `policy.edit` imports a file
- **THEN** the import waits for approval as one change

### Requirement: Every import line is checked before anything is added
<!-- source: product owner 5 Dec 2026 -->
Each list's `/check` route SHALL answer `200 { rows, invalid }`, write nothing and never wait for approval, for anyone whose role may change that list. A line MUST pass the checks its list's single add route makes. A line is also invalid when its entry is on another line (`repeated`) or already on the list (`exists`). If any line is invalid, the import MUST answer `422 VALIDATION_FAILED` with `lines` and `invalid`, and add nothing.

#### Scenario: A bad line
- **WHEN** one line of a block-list file is `https://x.com/a`
- **THEN** `/check` lists that line with `pattern_invalid`, and the import answers `422` and adds nothing

#### Scenario: A custom role checks a file
- **WHEN** a member whose role has `policy.edit` sends a productivity file to `/check`
- **THEN** it answers `200`, and the import itself answers `202` and waits for approval

#### Scenario: A rule already exists
- **WHEN** a productivity line matches an existing rule's department, type and app or website, ignoring case
- **THEN** the line is invalid with `exists`

### Requirement: Each list has its own columns
<!-- source: product owner 5 Dec 2026 · A20 -->
Productivity rules SHALL take `type` (`app` or `website`), app or website, `count as` (`productive`, `neutral` or `unproductive`) and an optional department. Blocked websites SHALL take a website and an optional reason, whole websites only, as the single add (A20). Private sites SHALL take a website; a site WorkBeat already keeps private is invalid with `private_already`.

#### Scenario: A department rule
- **WHEN** a productivity line is `website,youtube.com,unproductive,Sales`
- **THEN** the rule applies to the Sales department only

### Requirement: Staff import WorkBeat's private sites from a CSV file
<!-- source: product owner 5 Dec 2026 · A19 -->
Staff SHALL import WorkBeat's own private sites at `POST /v1/staff/sensitive-domains/import`, with a read-only `/check`, one website per line. The import MUST follow the rules above and wait for another staff member's approval, as the single add does.

#### Scenario: A WorkBeat private-site import
- **WHEN** staff import a file to `POST /v1/staff/sensitive-domains/import`
- **THEN** each line is checked as the staff single add, a site already on WorkBeat's list is `exists`, and the import waits for another staff member's approval
