## Why

The macOS agent now proves when input was posted by software instead of a physical device
(agent change `detect-synthetic-input`, agent ADR 0022). Each 10-minute activity bucket may carry an
`input_origin`: how many samples were measured, how many were driven only by software, how many saw
input the agent's tap missed, and which processes posted it. Today the API drops that field, so a
jiggler or script still reads as a fully active employee and no admin is told (Evasion Threat Model,
vector 1).

## What Changes

- **Ingest:** `activity_buckets[].input_origin` is accepted and stored on the bucket. It is optional;
  an invalid one is ignored, never a reason to refuse the batch (B37).
- **Alert:** after a batch is stored, a bucket with at least `syntheticAlertSamples` synthetic samples
  from any program, or at least `unattributedAlertSamples` unattributed
  samples, raises a backend-only tamper event `synthetic_input`. One open event per device: later
  findings add to its `repeat_count` until an admin resolves it.
- **Heartbeat:** `permissions.input_monitoring` is already accepted by the permissions map; no change.

## Capabilities

### New Capabilities

- `synthetic-input-alerts`: when a `synthetic_input` event is raised, what it holds.

### Modified Capabilities

- `activity-ingestion`: buckets carry `input_origin`.
- `usage-reports`: synthetic samples are subtracted from activity.

## Impact

- Migration `0022_input_origin.sql`: four columns on `activity_buckets`, `synthetic_input` in the tamper event types and in every company's alert types.
- Agent contract (`agent-contract.md`): the bucket's optional `input_origin`. Agents never send
  `synthetic_input` as a tamper event (`422`, like `duplicate_device_id`).
- Reports: every activity percent counts active samples minus synthetic samples (`usage-reports`).
  Unattributed samples still count, since their origin is unknown.
- The admin console needs a label for `synthetic_input` (WorkBeat-Admin-Console).
