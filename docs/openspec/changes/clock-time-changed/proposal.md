## Why

The Windows agent will report a PC clock that is still more than 5 minutes off the server after a Windows resync, as `clock_tampered` with `detail.offset_seconds` (request of 29 Nov 2026). Admins should read it as "Time changed" with the gap.

## What Changes

- Alert emails and Slack messages label `clock_tampered` "Time changed" and name the gap from `detail.offset_seconds`.
- No contract change: `clock_tampered`, `detail` and `repeat_count` are accepted as today.

## Capabilities

### New Capabilities

- `clock-alert-text`: how a clock alert reads.
