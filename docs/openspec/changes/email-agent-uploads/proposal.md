## Why

Developers upload agent packages to R2 from their own computer (`pnpm upload-agent`, B40), and installed agents update
only to a release WorkBeat staff publish in Agent releases. Nothing tells staff an upload is waiting, so an upload
nobody publishes reaches no computer. The product owner wants staff emailed when a version is uploaded (9 Dec 2026).

## What Changes

- New hourly job `POST /cron/agent-uploads` (B50) with its timer `workbeat-cron@agent-uploads.timer` at :15.
- It lists `agents/` in R2 and, for each `agents/<macos|windows>/<x.y.z>/<package>` with no published release of
  that platform and version, emails every enabled `super_admin` once: the platform, the version and a link to
  `<PORTAL_URL>/staff/releases`.
- Migration 0035: `agent_upload_notices (platform, version)` records what was emailed; the API may only insert.
- Agents: unchanged.

## Capabilities

### New Capabilities

- `agent-upload-emails`: staff are emailed once about each uploaded, unpublished agent version.

## Impact

- Code: `agent-uploads.ts`, `cron.controller.ts`, `Storage.agentKeys()`.
- Database: migration 0035, self-check `db/tests/0035_agent_upload_notices_test.sql`.
- Operations: one new timer (`db/cron/README.md`, `docs/operations/scheduled-jobs.md`).
