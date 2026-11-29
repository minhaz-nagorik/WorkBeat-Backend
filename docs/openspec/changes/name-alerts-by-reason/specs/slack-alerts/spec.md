## ADDED Requirements

### Requirement: A settings alert is named by its reason
<!-- source: admin A22 · admin A23 · A4 · Mac agent CHANGELOG 129, 130 · Windows agent S107 -->
In an alert email or Slack message, a `config_changed` event whose `detail.reason` the admin console names SHALL be named with that label, both on an instant alert's `Event:` line and on a digest line. A missing, non-text or unknown reason MUST keep "WorkBeat settings edited". Other event types MUST keep their own labels whatever their detail holds.

#### Scenario: A Mac's service switched off
- **WHEN** a company with instant delivery and `config_changed` on receives `config_changed` with detail `{"reason": "service_disabled", "source": "launch_daemon"}`
- **THEN** the alert's line reads `Event: WorkBeat service disabled`

#### Scenario: A digest with an uninstall
- **WHEN** an hourly digest lists a `config_changed` event with detail `{"reason": "uninstalled"}`
- **THEN** its line begins `• Uninstalled with the token on`

#### Scenario: A plist changed
- **WHEN** a `config_changed` event has detail `{"source": "launch_daemon", "change": "modified"}`
- **THEN** it is named `WorkBeat settings edited`
