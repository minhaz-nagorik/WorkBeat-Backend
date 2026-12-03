## Why

WorkBeat is in production and the agents are installed by hand, without MDM. Today a patch reaches a
computer only when IT runs the new Setup on it. The product owner wants (2 Dec 2026): developers upload a
new agent build to Cloudflare R2; a WorkBeat staff admin then only sets the version number; it becomes the
required version for every company, and each older agent updates itself, downloading straight from R2.

Most of this exists: releases, the policy's `min_agent_version` / `update_package_url` /
`update_package_sha256`, and the heartbeat's `policy_version` signal (`distribute-agents`). The gaps:
packages are on the API host's disk (B26), staff upload them through the API, and a release forces an
update only when staff also raise "Minimum supported".

## What Changes

- **Developers upload to R2.** A build goes to a fixed key in the screenshots bucket (same bucket and keys
  as the setup kits and guide videos): `agents/macos/universal/{version}/WorkBeat.pkg`,
  `agents/windows/{x64|arm64}/{version}/WorkBeat.msi`. The steps are in
  `docs/operations/upload-agent-to-r2.md`.
- **Staff set the version.** `POST /v1/staff/agent-releases` takes only `platform`, `version` and optional
  `release_notes`. The API finds the uploaded package(s), reads size and SHA-256 from R2 itself, and
  creates an `agent` release per architecture found, with `min_supported` = `version`, so every older agent
  of that platform updates. It stays an approval route.
- **Agents download from R2.** `update_package_url`, enrollment `package_url` and `GET /v1/downloads`
  links are presigned R2 URLs; the update URL is signed at the start of the UTC day so it stays the same
  all day (B16).
- **Removed:** `POST /v1/staff/agent-releases/upload-url` and `/v1/storage/agents/*`. A one-off script
  copies existing packages from `STORAGE_DIR/agents` to R2 before the deploy.
- Decision B40. No migration: the first release published after the deploy raises every policy.

No agent contract change: the policy fields are unchanged and the agents use the URL they are given (B26).

## Out of scope

- The Mac agent's own changes (verify the Developer ID signature, never reinstall the same package,
  enable self-update in Release). The Windows agent is untouched for now.
- The WorkBeat Admin release page (version field only).

## Capabilities

### New Capabilities

- `agent-publishing`: developer-uploaded packages in R2, published by version. Amends `distribute-agents`
  (`agent-releases`, `agent-updates`) and B26.
