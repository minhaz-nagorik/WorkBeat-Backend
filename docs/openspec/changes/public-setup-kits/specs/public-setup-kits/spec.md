## Purpose

How anyone visiting the public website downloads the Mac or Windows setup kit while the screenshots bucket stays private.

## ADDED Requirements

### Requirement: Setup kits redirect to a short signed link
<!-- source: request of 1 Dec 2026 · B26 -->
`GET /v1/setup/{os}` SHALL need no credential and, for `mac` or `windows`, answer `302` with `Cache-Control: no-store` and a `Location` presigned for `GET` of `setup/WorkBeat-Setup-mac.zip` or `setup/WorkBeat-Setup-windows.zip` in the screenshots bucket, valid for at most 600 seconds. The `Location` MUST NOT be logged.

#### Scenario: A visitor clicks Download for Windows
- **WHEN** anyone calls `GET /v1/setup/windows`
- **THEN** the response is `302` to a signed link for `setup/WorkBeat-Setup-windows.zip`

### Requirement: Only the two kits are reachable
<!-- source: B26 · Plan-v3.5 §5.3 "Secret" -->
Any other `{os}` SHALL get `404 NOT_FOUND`. The route MUST NOT sign any other key, and the screenshots bucket MUST NOT be publicly readable.

#### Scenario: Someone tries another path
- **WHEN** anyone calls `GET /v1/setup/linux`
- **THEN** the response is `404 NOT_FOUND`
