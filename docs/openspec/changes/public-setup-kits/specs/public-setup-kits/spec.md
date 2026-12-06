## Purpose

How anyone visiting the public website downloads the Mac or Windows setup kit while the screenshots bucket stays private.

## ADDED Requirements

### Requirement: Setup kits redirect to a short signed link
<!-- source: request of 1 Dec 2026 · B26 -->
`GET /v1/setup/{os}` SHALL need no credential and, for `mac` or `windows` from an allowed IP, answer `302` with `Cache-Control: no-store` and a `Location` presigned for `GET` of `setup/WorkBeat-Setup-mac.zip` or `setup/WorkBeat-Setup-windows.zip` in the screenshots bucket, valid for at most 600 seconds. The `Location` MUST NOT be logged.

#### Scenario: A visitor clicks Download for Windows
- **WHEN** a caller from an office IP calls `GET /v1/setup/windows`
- **THEN** the response is `302` to a signed link for `setup/WorkBeat-Setup-windows.zip`

### Requirement: Only the two kits are reachable
<!-- source: B26 · Plan-v3.5 §5.3 "Secret" -->
Any other `{os}` SHALL get `404 NOT_FOUND`. The route MUST NOT sign any other key, and the screenshots bucket MUST NOT be publicly readable.

#### Scenario: Someone tries another path
- **WHEN** anyone calls `GET /v1/setup/linux`
- **THEN** the response is `404 NOT_FOUND`

### Requirement: Only office IPs may download
<!-- source: request of 1 Dec 2026 -->
`GET /v1/setup/{os}` SHALL answer `302` only when the caller's IP is listed in `SETUP_KIT_ALLOWED_IPS`; any other IP, or every IP when the list is empty, SHALL get `403 FORBIDDEN` with `error` "This IP is not recognised". Both answers MUST carry `Access-Control-Allow-Origin: *`.

#### Scenario: A visitor outside the office
- **WHEN** a caller whose IP is not listed calls `GET /v1/setup/mac`
- **THEN** the response is `403 FORBIDDEN` and no signed link is returned

#### Scenario: No office IP configured
- **WHEN** `SETUP_KIT_ALLOWED_IPS` is empty
- **THEN** every call to `GET /v1/setup/{os}` gets `403 FORBIDDEN`

### Requirement: The Windows kit carries Setup and the Uninstaller
<!-- source: request of 6 Dec 2026 -->
`pnpm upload-agent <WorkBeatSetup.exe> windows <x.y.z>` SHALL upload to `setup/WorkBeat-Setup-windows.zip` a stored zip holding `WorkBeatSetup.exe` and `WorkBeatUninstaller.exe`, the latter taken from the folder of the Setup given. When that folder has no `WorkBeatUninstaller.exe` the command MUST refuse before uploading anything.

#### Scenario: Both files are beside each other
- **WHEN** a developer uploads `WorkBeatSetup.exe` from a folder that also holds `WorkBeatUninstaller.exe`
- **THEN** `setup/WorkBeat-Setup-windows.zip` holds both, byte for byte

#### Scenario: The Uninstaller is missing
- **WHEN** the Setup's folder has no `WorkBeatUninstaller.exe`
- **THEN** the command fails and neither `agents/windows/{version}/WorkBeatSetup.exe` nor the kit is uploaded
