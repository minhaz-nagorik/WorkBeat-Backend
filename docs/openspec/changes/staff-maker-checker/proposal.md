## Why

The product owner decided on 30 Nov 2026 that WorkBeat staff check each other the way Company
Admins do: a `super_admin`'s write in the staff area waits for a second `super_admin` before it
takes effect. Today one staff account can suspend a company, change its licence or remove another
staff member alone, with no second pair of eyes.

## What Changes

- A `super_admin` write on a staff approval route is validated as today, rolled back and stored as
  a pending staff change answered `202 { change }` while another enabled `super_admin` exists; with
  only one, it applies at once.
- `GET /v1/staff/changes`, `POST /v1/staff/changes/:id/approve`, `POST /v1/staff/changes/:id/reject`,
  `DELETE /v1/staff/changes/:id`; approval replays the request as the approver.
- Emails to the other staff when a change waits, and to the requester when it is decided.
- Migration 0023: `changes` takes staff rows (`company_id` NULL) visible only in `staff` scope.

## Capabilities

### New Capabilities

- `staff-approvals`: staff maker-checker, the staff change routes and their emails.

### Modified Capabilities

None. Company changes (`change-approvals`, `maker-checker`) are unchanged.

## Impact

- Consumed by the web platform (staff Approvals page, `202` handling on staff pages).
- The staff data boundary (`staff-data-boundary`) holds: a staff change never carries employee data.
