## Why

The public website needs Mac and Windows download buttons for the setup kits (request of 1 Dec 2026). No separate public bucket is available, so the kits live in the private screenshots bucket under `setup/` and the API hands out short presigned links to just those two objects.

## What Changes

- New unauthenticated `GET /v1/setup/{os}` (`mac`, `windows`) answers `302` to a presigned R2 URL for a fixed key.
- Only IPs in the new `SETUP_KIT_ALLOWED_IPS` setting get the link; others get `403 FORBIDDEN` "This IP is not recognised".
- No contract change for the agents; `GET /v1/downloads` is unchanged.

## Capabilities

### New Capabilities

- `public-setup-kits`: how the website's download buttons reach the setup kits.
