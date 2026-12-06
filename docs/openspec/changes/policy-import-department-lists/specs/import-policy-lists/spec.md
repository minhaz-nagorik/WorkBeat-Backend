## ADDED Requirements

### Requirement: A department cell lists several departments
<!-- source: owner 6 Dec 2026 · backend `rules-for-chosen-departments` · backend `department-block-rules` -->
In productivity-rule and blocked-website imports the department cell SHALL be a comma-separated list; cells after it MUST count as more names, trimmed and kept once ignoring case. A line MUST add one rule per department, or one for the whole company with none. Line checks MUST apply to each department; `created` MUST count rules.

#### Scenario: A quoted list
- **WHEN** a productivity line is `website,youtube.com,unproductive,"Sales, Marketing"`
- **THEN** the import adds two rules, one for Sales and one for Marketing
- **AND** `created` is 2

#### Scenario: An unquoted list
- **WHEN** a blocked-website line is `facebook.com,Social media,Sales, Marketing`
- **THEN** the site is blocked for Sales and for Marketing

#### Scenario: One department already has the rule
- **WHEN** a line lists Sales and Marketing and Marketing already has a rule for that app or website
- **THEN** the line is invalid with `exists` and nothing is added
