## Purpose

WorkBeat staff replace a company's uninstall token when it leaks, and every device of the company takes the new one.

## ADDED Requirements

### Requirement: Staff reissue a company's uninstall token
<!-- source: B39 · B6 · D41 -->
`POST /v1/staff/companies/:id/uninstall-token/reissue` SHALL, for a `super_admin` only, set a new random `wbu_` token's SHA-256 in `companies.uninstall_token_hash` and its ciphertext in `uninstall_token_ciphertext`, and return `{ uninstall_token }` once with `Cache-Control: no-store`. Any company user MUST get `403 FORBIDDEN`; an unknown company `404 NOT_FOUND`.

#### Scenario: Staff replace a leaked token
- **WHEN** a super_admin posts to the route for a company
- **THEN** the response is `200` with a new `uninstall_token` starting `wbu_`
- **AND** the company admin's `POST /v1/license/uninstall-token/reveal` returns the new token

#### Scenario: A company admin tries
- **WHEN** a company_admin posts to the route
- **THEN** the response is `403` with `code` `FORBIDDEN` and the token is unchanged

### Requirement: Every device takes the new token
<!-- source: B39 · B5 -->
A reissue SHALL raise the company's `policy_version` in the same transaction, and `GET /v1/agents/policy` MUST then carry the new `uninstall_token_hash` for every device of the company. The licence key, devices and seats MUST NOT change.

#### Scenario: A device's next policy
- **WHEN** staff reissue the token and a device of the company then sends a heartbeat
- **THEN** its `policy_version` is higher and its policy carries the new token's hash

### Requirement: Company admins receive the new token
<!-- source: B39 · B6 -->
After commit, the API SHALL email the new token to every enabled `company_admin` of the company. The token MUST NOT appear in any log line.

#### Scenario: Two admins
- **WHEN** staff reissue the token of a company with two enabled company admins
- **THEN** both receive an email with the new token
