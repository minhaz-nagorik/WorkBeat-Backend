## ADDED Requirements

### Requirement: A publish needs the version's Setup kit
<!-- source: product owner 14 Dec 2026 -->
`POST /v1/staff/agent-releases` SHALL answer `422 VALIDATION_FAILED` on `version`, and write no row, when `setup/{platform}/{version}/WorkBeat-Setup-{mac|windows}.zip` is not in the screenshots bucket, so every published version can be downloaded from the website.

#### Scenario: The package is there but its kit is not
- **WHEN** `agents/windows/1.4.0/WorkBeatSetup.exe` is in R2 but `setup/windows/1.4.0/WorkBeat-Setup-windows.zip` is not, and staff publish `windows` `1.4.0`
- **THEN** the response is `422 VALIDATION_FAILED` on `version` and no release is written
