## Why

A custom role with the deployment permission installs WorkBeat but could not read the licence key or uninstall
token, so the Company Admin had to pass them on by hand. The product owner wants that role to see them like a
Company Admin, and to copy one from the website's sign-in dialog (8 Dec 2026).

## What Changes

- `GET /v1/license`, `POST /v1/license/reveal`, `POST /v1/license/uninstall-token/reveal`, `GET /v1/company/setup`
  and `POST /v1/company/setup/steps` need the `deployment` permission (Company Admins keep it). The three POSTs need no approval.
- The login, logout and those licence routes answer CORS requests from the origins in `SITE_ORIGINS` only.

## Capabilities

### New Capabilities

- `install-key-access`: who reads the install keys, and the website's sign-in-and-copy.
