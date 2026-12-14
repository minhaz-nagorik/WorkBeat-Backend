## MODIFIED Requirements

### Requirement: Setup kits redirect to a short signed link
<!-- source: request of 1 Dec 2026 · product owner 14 Dec 2026 · B26 -->
`GET /v1/setup/{os}` SHALL need no credential and, for `mac` or `windows` from an allowed IP, answer `302` with `Cache-Control: no-store` and a `Location` presigned for `GET` of `setup/{platform}/{version}/WorkBeat-Setup-{mac|windows}.zip` in the screenshots bucket, where `platform` is `macos` or `windows` and `version` is that platform's newest published release, valid for at most 600 seconds. With no published release for the platform, or no kit in R2 for its version, it SHALL answer `404 NOT_FOUND` and give no link. It MUST NOT sign a kit of a version that is not published. The `Location` MUST NOT be logged.

#### Scenario: A visitor clicks Download for Windows
- **WHEN** Windows `1.0.36` is the newest published release and a caller from an office IP calls `GET /v1/setup/windows`
- **THEN** the response is `302` to a signed link for `setup/windows/1.0.36/WorkBeat-Setup-windows.zip`

#### Scenario: A newer version is uploaded but not published
- **WHEN** `upload-agent` uploaded Windows `1.0.38` and staff have not published it
- **THEN** `GET /v1/setup/windows` still links to the published `1.0.36` kit

#### Scenario: The published version has no kit
- **WHEN** Windows `1.0.35` is the newest published release and `setup/windows/1.0.35/WorkBeat-Setup-windows.zip` is not in R2
- **THEN** `GET /v1/setup/windows` answers `404 NOT_FOUND`, not a link to a missing object

#### Scenario: Nothing published yet
- **WHEN** no Mac release is published and an office caller calls `GET /v1/setup/mac`
- **THEN** the response is `404 NOT_FOUND`

### Requirement: The Windows kit carries Setup and the Uninstaller
<!-- source: request of 6 Dec 2026 · product owner 14 Dec 2026 -->
`pnpm upload-agent <WorkBeatSetup.exe> windows <x.y.z>` SHALL upload to `setup/windows/{x.y.z}/WorkBeat-Setup-windows.zip` a stored zip holding `WorkBeatSetup.exe` and `WorkBeatUninstaller.exe`, the latter taken from the folder of the Setup given. When that folder has no `WorkBeatUninstaller.exe` the command MUST refuse before uploading anything. `pnpm upload-agent <Setup kit .zip> macos <x.y.z>` SHALL upload the kit to `setup/macos/{x.y.z}/WorkBeat-Setup-mac.zip`; a bare `.pkg` MUST be refused.

#### Scenario: Both files are beside each other
- **WHEN** a developer uploads `WorkBeatSetup.exe` 1.4.0 from a folder that also holds `WorkBeatUninstaller.exe`
- **THEN** `setup/windows/1.4.0/WorkBeat-Setup-windows.zip` holds both, byte for byte

#### Scenario: The Uninstaller is missing
- **WHEN** the Setup's folder has no `WorkBeatUninstaller.exe`
- **THEN** the command fails and neither `agents/windows/{version}/WorkBeatSetup.exe` nor the kit is uploaded

#### Scenario: A bare Mac package
- **WHEN** a developer runs `pnpm upload-agent WorkBeat.pkg macos 1.4.0`
- **THEN** the command fails and nothing is uploaded
