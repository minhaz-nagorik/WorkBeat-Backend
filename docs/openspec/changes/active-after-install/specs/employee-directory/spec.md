## ADDED Requirements

### Requirement: A newly installed computer is active
<!-- source: owner 6 Dec 2026 · B12 -->
An `online` device whose `enrolled_at` is within the last 15 minutes and whose `last_input_at` is NULL SHALL be active, so an employee who has just installed WorkBeat never shows `idle` before the agent's first input report. Once `last_input_at` is set, the device MUST follow the input rule alone.

#### Scenario: Just installed
- **WHEN** a device enrolled 2 minutes ago is online and has reported no input yet
- **THEN** the employee's `presence` is `active`

#### Scenario: First input report says idle
- **WHEN** a device enrolled 6 minutes ago reports input 9 minutes before its heartbeat, with a 300-second threshold
- **THEN** `presence` is `idle`

#### Scenario: An old device that never reports input
- **WHEN** a device enrolled 2 hours ago has `last_input_at` NULL and no recent active buckets
- **THEN** `presence` is `idle`
