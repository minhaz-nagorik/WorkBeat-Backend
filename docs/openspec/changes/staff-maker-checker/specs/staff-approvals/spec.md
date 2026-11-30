## Purpose

How a WorkBeat staff write waits for a second staff member: it is checked and stored, not applied,
and another `super_admin` approves, rejects or sees it fail.

## ADDED Requirements

### Requirement: Staff writes wait for a second staff member
<!-- source: product owner 30 Nov 2026 -->
A `super_admin`'s write on a staff approval route SHALL be validated exactly as today, including `404`, `409` and `422`, then rolled back and stored as a staff change answered `202 { change }` with `status` `pending`, while another enabled `super_admin` exists. With no other enabled `super_admin` it MUST apply at once as today.

#### Scenario: Two staff members
- **WHEN** staff member A suspends a company
- **THEN** the response is `202` with `change.status` `pending` and the company is still active

#### Scenario: The only staff member
- **WHEN** only one enabled `super_admin` exists and they suspend a company
- **THEN** the company is suspended at once

#### Scenario: An invalid request
- **WHEN** a staff member patches a licence with a negative seat limit
- **THEN** the response is `422 VALIDATION_FAILED` and no change is stored

### Requirement: The staff approval routes
<!-- source: product owner 30 Nov 2026 -->
Every staff write SHALL be an approval route: company create, update, suspend and restore; custom domain; licence update and reissue; temporary password; agent release create and withdraw; sensitive domains; staff invitations, their resend and revoke; staff user removal. `POST /v1/staff/agent-releases/upload-url` MUST NOT be one, since it only signs an upload.

#### Scenario: Uploading a release
- **WHEN** staff member A gets an upload URL and posts the release
- **THEN** the upload URL is `200` at once and the release is `202` pending

### Requirement: A deferred staff write sends nothing
<!-- source: product owner 30 Nov 2026 -->
A staff write stored as a pending change MUST NOT send its email (company invitations, licence reissue, staff invitation, temporary password) or write any row other than the change. Approval MUST send them once, as the applied request would.

#### Scenario: A licence reissue waits
- **WHEN** staff member A reissues a licence key
- **THEN** no email is sent and the old key still works
- **AND** when staff member B approves it, the company admins get one email with the new key

### Requirement: Staff list and decide staff changes
<!-- source: product owner 30 Nov 2026 -->
`GET /v1/staff/changes` SHALL return to a `super_admin`, newest first and at most 500, every staff change, filtered by `status` and `resource`; company users MUST get `403`. `POST /v1/staff/changes/:id/reject` with an optional `reason` (≤ 500) MUST set `rejected`. Deciding a change that is not `pending` MUST get `409 CONFLICT`.

#### Scenario: A company admin asks
- **WHEN** a `company_admin` calls `GET /v1/staff/changes`
- **THEN** the response is `403 FORBIDDEN`

#### Scenario: Rejecting twice
- **WHEN** staff member B rejects a change and then approves it
- **THEN** the second call is `409 CONFLICT`

### Requirement: Nobody decides their own staff change
<!-- source: product owner 30 Nov 2026 -->
The `super_admin` who asked MUST NOT approve or reject their own change (`403 FORBIDDEN`) unless no other enabled `super_admin` remains. They MAY cancel it with `DELETE /v1/staff/changes/:id` while it is `pending` (`204`); another staff member's cancel MUST get `404`, a decided change `409 CONFLICT`.

#### Scenario: Approving one's own change
- **WHEN** staff member A approves the change A asked for while B is enabled
- **THEN** the response is `403 FORBIDDEN` and the change stays `pending`

#### Scenario: The other staff member was removed
- **WHEN** B is removed while A's change waits
- **THEN** A may approve it and it applies

### Requirement: Approval applies the stored request as the approver
<!-- source: product owner 30 Nov 2026 -->
`POST /v1/staff/changes/:id/approve` SHALL replay the stored request as the approving `super_admin`, in `staff` scope, so the record it writes names that staff member. On success the change MUST become `approved`; when the request no longer applies it MUST become `failed` with the API error's `code` and `message`.

#### Scenario: The company was restored meanwhile
- **WHEN** B approves A's "restore company" after the company was already restored
- **THEN** the change is `failed` with `error.code` `CONFLICT`

### Requirement: A staff change carries no tenant data
<!-- source: D41 · product owner 30 Nov 2026 -->
A staff change SHALL carry the same fields as a company change, with a plain-language `summary` naming at most the company name, a domain, a version or an email, and MUST NOT carry an employee, device, URL or screenshot. Staff changes MUST be readable only in `staff` scope and company changes MUST never be readable there.

#### Scenario: Company and staff changes stay apart
- **WHEN** a company has pending changes and a `super_admin` calls `GET /v1/staff/changes`
- **THEN** none of the company's changes is returned

### Requirement: Staff changes are announced by email
<!-- source: product owner 30 Nov 2026 -->
A new pending staff change SHALL email every other enabled `super_admin`, at most once per 15 minutes. An approved, rejected or failed staff change MUST email the requester while they are enabled.

#### Scenario: Two changes in a minute
- **WHEN** staff member A makes two changes one minute apart
- **THEN** staff member B gets one email
