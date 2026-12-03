## Purpose

How agent packages uploaded to Cloudflare R2 by developers become a release when WorkBeat staff set the
version, and how agents download them from R2.

## ADDED Requirements

### Requirement: Staff publish a version that developers uploaded
<!-- source: B40 · B41 · amends distribute-agents/agent-releases "Staff publish a release" -->
`POST /v1/staff/agent-releases` SHALL take `platform`, `version` and optional `release_notes` from a `super_admin`. There is one agent per platform, one `.pkg` for every Mac and one `.msi` for every Windows computer, so when that platform's package exists in R2 it MUST create one `agent` release with `min_supported` = `version`, and answer `201` with it.

#### Scenario: A Mac build was uploaded
- **WHEN** `agents/macos/1.4.0/WorkBeat.pkg` is in R2 and staff publish `macos` `1.4.0`
- **THEN** the response is `201` with one release, `min_supported` `1.4.0` and no `arch`

#### Scenario: A Windows build was uploaded
- **WHEN** `agents/windows/1.4.0/WorkBeatSetup.exe` is in R2 and staff publish `windows` `1.4.0`
- **THEN** the response is `201` with one release, offered to every Windows computer whatever its processor

#### Scenario: Nothing was uploaded
- **WHEN** staff publish `macos` `1.5.0` and no package exists at its key
- **THEN** the response is `422 VALIDATION_FAILED` on `version` and no row is written

#### Scenario: The version exists
- **WHEN** staff publish a `platform` and `version` that already has a release
- **THEN** the response is `409 CONFLICT`

### Requirement: The API reads the package itself
<!-- source: B40 · B41 · Plan-v3.5 §5.7 -->
The release's `storage_path` SHALL be `{platform}/{version}/WorkBeat.pkg` (macOS) or `WorkBeatSetup.exe` (Windows, B43), its R2 key `agents/` + `storage_path`, and the API MUST compute `size_bytes` and `sha256` by reading the object from R2. A request body MUST NOT set them.

#### Scenario: The hash comes from the uploaded bytes
- **WHEN** staff publish `macos` `1.4.0`
- **THEN** the release's `sha256` is the SHA-256 of the object at `agents/macos/1.4.0/WorkBeat.pkg`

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

### Requirement: One agent per platform, chosen by platform alone
<!-- source: B41 · amends distribute-agents/agent-releases (arch per platform), distribute-agents/agent-updates and installer-downloads (release by arch), enroll-devices/license-validation (package by arch) -->
The release offered to a device, to `POST /v1/license/validate` and by `GET /v1/downloads` SHALL be the newest `agent` release of its platform. A device's or request's `arch` MUST NOT choose a package; agents still send it and the API still accepts it.

#### Scenario: A Windows ARM laptop
- **WHEN** a Windows device with `arch` `arm64` fetches policy and the newest Windows release is `1.4.0`
- **THEN** its `update_package_url` is the `1.4.0` `WorkBeatSetup.exe`

### Requirement: Releases are never withdrawn
<!-- source: B41 · replaces distribute-agents/agent-releases "Staff withdraw a release and list releases" and every withdrawn-release scenario in distribute-agents, serve-agent-policy, enroll-devices and administer-platform -->
Only the newest version of each platform is supported, and a bad build is replaced by publishing a newer one. `POST /v1/staff/agent-releases/:id/withdraw` MUST answer `404`, and releases carry no `withdrawn_at`.

#### Scenario: The old withdraw route
- **WHEN** staff call `POST /v1/staff/agent-releases/{id}/withdraw`
- **THEN** the response is `404` and the release is unchanged

### Requirement: A publish must be above the current release
<!-- source: B41 -->
A publish MUST name a version above the platform's newest release, checked when it is requested and again when it is approved; otherwise the response is `409 CONFLICT` on `version`, naming the current version, and no row is written.

#### Scenario: A lower version
- **WHEN** macOS `1.4.0` is published and staff publish `macos` `1.3.5`
- **THEN** the response is `409 CONFLICT` on `version` naming `1.4.0`

#### Scenario: A higher version was approved first
- **WHEN** staff request `macos` `1.5.0`, then `1.6.0` is approved before it
- **THEN** approving `1.5.0` fails and nothing is published

### Requirement: Each agent asks for its update link at its platform's route
<!-- source: B42, B43 -->
`GET /v1/agents/update-package/{os}` SHALL return to an authenticated device whose platform is `{os}` (`macos` or `windows`) the newest release of that platform's `version`, `sha256`, `url` and `expires_at`; `url` is an R2 GET of that package signed at the request for 300 seconds. It SHALL answer JSON, never a redirect, SHALL NOT carry the package and has no IP check. `GET /v1/agents/update-package` without `{os}` SHALL NOT exist.

#### Scenario: A Mac asks for its link
- **WHEN** macOS `1.4.0` is published and an enrolled Mac calls `/v1/agents/update-package/macos` with its device key
- **THEN** the response is `200` with `version` `1.4.0`, its `sha256`, and a `url` whose `X-Amz-Expires` is `300`

#### Scenario: A Windows PC asks for its link
- **WHEN** Windows `1.4.0` is published and an enrolled Windows PC calls `/v1/agents/update-package/windows`
- **THEN** the response is `200` with `version` `1.4.0` and a `url` of `agents/windows/1.4.0/WorkBeatSetup.exe`

#### Scenario: The other platform's route
- **WHEN** an enrolled Windows PC calls `/v1/agents/update-package/macos`, or a Mac calls `/windows`, or any device calls `/linux`
- **THEN** the response is `404 NOT_FOUND`, as when the platform has no release

#### Scenario: The old route
- **WHEN** any agent calls `GET /v1/agents/update-package`
- **THEN** the response is `404`

#### Scenario: An older agent
- **WHEN** an agent from before this route reads its policy
- **THEN** the policy still carries `update_package_url`

#### Scenario: A revoked key
- **WHEN** the device key is unknown
- **THEN** the response is `401 DEVICE_REVOKED`, as on every agent route
