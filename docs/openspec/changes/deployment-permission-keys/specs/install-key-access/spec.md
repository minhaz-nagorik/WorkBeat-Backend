## Purpose

Who may read the licence key and uninstall token, and how the website signs in, copies one and signs out.

## ADDED Requirements

### Requirement: The deployment permission reads the install keys
<!-- source: B6 · D41 -->
`GET /v1/license`, `POST /v1/license/reveal`, `POST /v1/license/uninstall-token/reveal`, `GET /v1/company/setup` and `POST /v1/company/setup/steps` SHALL answer a `company_admin` and a member whose role has `deployment`, without an approval. Any other member MUST get `403 FORBIDDEN`.

#### Scenario: A deployment role reveals the key
- **WHEN** a member with `deployment` posts to `/v1/license/reveal`
- **THEN** the response is `200` with `key` and `Cache-Control: no-store`

#### Scenario: A role without it
- **WHEN** a member without `deployment` posts to `/v1/license/reveal`
- **THEN** the response is `403` with `code` `FORBIDDEN`

### Requirement: Only the website's origins may call the key routes cross-origin
<!-- source: B6 -->
For an `Origin` listed in `SITE_ORIGINS`, `/v1/auth/login`, `/v1/auth/logout`, `/v1/license`, `/v1/license/reveal` and `/v1/license/uninstall-token/reveal` SHALL send `Access-Control-Allow-Origin` with that origin and answer `OPTIONS` with `204`. Every other route and origin MUST get no CORS header.

#### Scenario: The website signs in
- **WHEN** `https://tryworkbeat.com` sends `OPTIONS /v1/auth/login`
- **THEN** the response is `204` and allows `authorization` and `content-type`

#### Scenario: Another origin
- **WHEN** `https://evil.test` calls `GET /v1/license`
- **THEN** the response has no `Access-Control-Allow-Origin`
