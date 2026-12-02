## Purpose

How agent packages uploaded to Cloudflare R2 by developers become a release when WorkBeat staff set the
version, and how agents download them from R2.

## ADDED Requirements

### Requirement: Staff publish a version that developers uploaded
<!-- source: B40 · amends distribute-agents/agent-releases "Staff publish a release" -->
`POST /v1/staff/agent-releases` SHALL take `platform`, `version` and optional `release_notes` from a `super_admin`. For each architecture of the platform (`universal` for `macos`; `x64`, `arm64` for `windows`) whose package exists in R2, it MUST create an `agent` release with `min_supported` = `version`, and answer `201` with the releases created.

#### Scenario: A Mac build was uploaded
- **WHEN** `agents/macos/universal/1.4.0/WorkBeat.pkg` is in R2 and staff publish `macos` `1.4.0`
- **THEN** the response is `201` with one release, `arch` `universal` and `min_supported` `1.4.0`

#### Scenario: Only the x64 MSI was uploaded
- **WHEN** only `agents/windows/x64/1.4.0/WorkBeat.msi` is in R2 and staff publish `windows` `1.4.0`
- **THEN** the response is `201` with one `x64` release

#### Scenario: Nothing was uploaded
- **WHEN** staff publish `macos` `1.5.0` and no package exists at its key
- **THEN** the response is `422 VALIDATION_FAILED` on `version` and no row is written

#### Scenario: The version exists
- **WHEN** staff publish a `platform` and `version` that already has a release
- **THEN** the response is `409 CONFLICT`

### Requirement: The API reads the package itself
<!-- source: B40 · Plan-v3.5 §5.7 -->
The release's `storage_path` SHALL be `{platform}/{arch}/{version}/WorkBeat.pkg` (macOS) or `.msi` (Windows), its R2 key `agents/` + `storage_path`, and the API MUST compute `size_bytes` and `sha256` by reading the object from R2. A request body MUST NOT set them.

#### Scenario: The hash comes from the uploaded bytes
- **WHEN** staff publish `macos` `1.4.0`
- **THEN** the release's `sha256` is the SHA-256 of the object at `agents/macos/universal/1.4.0/WorkBeat.pkg`

### Requirement: A published version is required for every company
<!-- source: B40 · distribute-agents/agent-releases "A release change reaches every policy" -->
Publishing SHALL raise every company's `policy_version` in the same transaction, so each device's next policy carries the new `min_agent_version` and `update_package_url`.

#### Scenario: An older Mac
- **WHEN** staff publish `macos` `1.4.0` and a Mac on `1.3.0` sends a heartbeat
- **THEN** its `policy_version` is higher and its policy carries `min_agent_version` `1.4.0` and the `1.4.0` package

### Requirement: Agents download packages from R2
<!-- source: B40 · B16 · distribute-agents/agent-updates -->
`update_package_url`, enrollment `package_url` and `GET /v1/downloads` URLs SHALL be presigned R2 `GET` URLs for the release's key. The update URL MUST use the start of the UTC day as its signing time, so every instance returns the same URL all day.

#### Scenario: The same URL all day
- **WHEN** a device fetches policy at 09:00 and 17:00 UTC on one day
- **THEN** both carry the same `update_package_url`, and it is an R2 URL

### Requirement: The API no longer stores packages
<!-- source: B40 · amends B26 -->
`POST /v1/staff/agent-releases/upload-url` and `/v1/storage/agents/*` MUST answer `404`.

#### Scenario: The old upload route
- **WHEN** staff call `POST /v1/staff/agent-releases/upload-url`
- **THEN** the response is `404`
