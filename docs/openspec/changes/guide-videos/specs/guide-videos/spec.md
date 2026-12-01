## Purpose

Signed-in admins watch a short walkthrough of what their role can do.

## ADDED Requirements

### Requirement: Each role gets its guide videos
<!-- source: D41 · B26 -->
`GET /v1/guides` SHALL, for any signed-in portal user, return `{ data: [{ key, title, url, expires_at }] }`: first the role's guide (for a `super_admin` `workbeat-admin`, `guides/workbeat-admin.mp4`; for a `company_admin` `company-admin`, `guides/company-admin.mp4`), then, for a `super_admin`, a `company_admin` or a member whose role has the `deployment` permission, the install guides `install-macos-latest`, `install-macos-12` and `install-windows` (`guides/<key>.mp4`). Anyone else gets an empty list. Each `url` MUST be a signed R2 GET URL valid for at most 6 hours. Without a session the response MUST be `401`.

#### Scenario: A Company Admin opens the Overview
- **WHEN** a company_admin calls the route
- **THEN** the response is `200` with four guides, the first with `key` `company-admin`, then the three install guides, each with a signed R2 `url`

#### Scenario: An IT Admin
- **WHEN** a member whose role has the `deployment` permission calls the route
- **THEN** the response is `200` with only the three install guides

#### Scenario: Staff
- **WHEN** a super_admin calls the route
- **THEN** the response is `200` with `workbeat-admin` first, then the three install guides

#### Scenario: A member
- **WHEN** a member without the `deployment` permission (for example a Manager) calls the route
- **THEN** the response is `200` with an empty `data` list

### Requirement: Guide videos are never deleted by the API
<!-- source: B26 -->
The API SHALL NOT write or delete any object under `guides/`. The guides are uploaded once by an operator.

#### Scenario: Screenshot cleanup runs
- **WHEN** `POST /cron/cleanup` removes expired screenshots
- **THEN** no object under `guides/` is touched
