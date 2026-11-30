## Why

The uninstall token is the only thing that lets someone remove WorkBeat from a company computer. If it
leaks, for example to an employee, staff need to replace it the way they replace a leaked licence key
(`staff-license-reissue`). Only WorkBeat staff may do it (product owner, 30 Nov 2026).

## What Changes

- **`POST /v1/staff/companies/:id/uninstall-token/reissue`** (super_admin only): a new `wbu_` token replaces
  `companies.uninstall_token_hash` and `uninstall_token_ciphertext`. Returned once, emailed to the company admins.
- The new hash raises the company's `policy_version` (existing `companies_policy` trigger), so every device
  takes it with its next policy. No schema change, no agent change.

## Capabilities

### New Capabilities

- `staff-uninstall-token-reissue`: staff replace a company's uninstall token.
