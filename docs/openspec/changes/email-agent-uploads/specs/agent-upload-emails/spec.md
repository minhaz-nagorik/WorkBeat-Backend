## ADDED Requirements

### Requirement: Staff are emailed about an uploaded agent version not yet published
<!-- source: product owner 9 Dec 2026 · B50 -->
`POST /cron/agent-uploads`, called hourly by the scheduler, SHALL list the keys under `agents/` in R2. For each key
`agents/<platform>/<x.y.z>/<package>`, where platform is `macos` or `windows` and the package is `WorkBeat.pkg` or
`WorkBeatSetup.exe`, with no `agent_releases` row of product `agent` for that platform and version, it MUST email
every `super_admin` user that is not disabled. The email MUST name the platform and the version and link to
`<PORTAL_URL>/staff/releases`. Any other key MUST be ignored.

#### Scenario: A new Mac version
- **WHEN** `agents/macos/1.0.3/WorkBeat.pkg` is in R2 and macOS 1.0.3 is not published
- **THEN** each enabled staff member gets an email naming macOS 1.0.3 with a link to Agent releases

#### Scenario: Already published
- **WHEN** `agents/windows/1.2.0/WorkBeatSetup.exe` is in R2 and Windows 1.2.0 is published
- **THEN** no email is sent about it

#### Scenario: Not a package
- **WHEN** R2 holds `agents/macos/1.0.3/notes.txt` or `setup/WorkBeat-Setup-mac.zip`
- **THEN** neither key causes an email

### Requirement: Each version is emailed once
<!-- source: B50 -->
The job MUST record each platform and version it emails about in `agent_upload_notices` in the same transaction that
finds it, and MUST NOT email about a recorded one again. An email is sent after that transaction commits; a failed
send MUST be logged without the recipient's address and MUST NOT be retried. The API role MUST NOT be able to update or delete
a notice.

#### Scenario: The next run
- **WHEN** the job runs again and macOS 1.0.3 is still unpublished
- **THEN** no second email is sent about it

#### Scenario: A send fails
- **WHEN** the mail provider refuses one email
- **THEN** the failure is logged, the other emails are still sent, and the version is not emailed again
