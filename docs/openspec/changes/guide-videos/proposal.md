## Why

Non-technical admins need to learn WorkBeat without a call. Two short walkthrough videos (one for WorkBeat
staff, one for Company Admins) and three install videos are uploaded once to the existing R2 bucket under `guides/`, and the admin
console plays the one that fits the signed-in user.

## What Changes

- **`GET /v1/guides`** (any signed-in portal user, staff included): returns the guide video for the caller's
  role as short-lived signed R2 URLs: the role's walkthrough (`super_admin`: `guides/workbeat-admin.mp4`,
  `company_admin`: `guides/company-admin.mp4`), then the three install videos (macOS 13+, macOS 12, Windows) for
  everyone who installs (staff, Company Admins, roles with `deployment`). Anyone else gets an empty list.
- The videos are uploaded once by an operator under `guides/`. Nothing in the API writes or deletes there;
  the screenshot cleanup only deletes paths it tracks in `screenshots`. No schema change.

## Capabilities

### New Capabilities

- `guide-videos`: the admin console's how-to videos.
