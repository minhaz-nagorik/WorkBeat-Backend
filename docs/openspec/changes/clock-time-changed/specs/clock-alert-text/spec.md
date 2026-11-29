## Purpose

How a `clock_tampered` alert reads.

## ADDED Requirements

### Requirement: A clock alert message names the gap
<!-- source: Windows agent request 29 Nov 2026 ("Time changed" clock alert) · A4 -->
Alert emails and Slack messages SHALL label `clock_tampered` "Time changed", the admin's label. When `detail.offset_seconds` is a number (PC time minus server time), the event MUST be followed by the gap in brackets, for example `Time changed (PC clock 1 h 2 min ahead)`, in the instant `Event:` line and in a digest line. `clock_tampered` stays the event type: no new type is added, and `detail` is stored as sent.

#### Scenario: An instant Windows clock alert
- **WHEN** a company with instant delivery gets `clock_tampered` with `detail.offset_seconds` 3720
- **THEN** the email reads `Event: Time changed (PC clock 1 h 2 min ahead)`

#### Scenario: A Mac clock alert in a digest
- **WHEN** a digest includes `clock_tampered` with `detail.step_seconds` only
- **THEN** its line reads `• Time changed on <computer>…` with no gap
