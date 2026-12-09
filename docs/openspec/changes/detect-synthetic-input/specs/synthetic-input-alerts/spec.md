## ADDED Requirements

### Requirement: synthetic_input alerts are paused
<!-- source: B37 · owner 9 Dec 2026 -->
The API MUST NOT raise a `synthetic_input` event until the owner brings the alert back. It SHALL still store each bucket's `input_origin` and leave `synthetic_samples` out of activity. The requirements below apply only once the alert is back.

#### Scenario: A script keeps the employee active while paused
- **WHEN** a batch holds a bucket with 12 synthetic samples from `python3.11`
- **THEN** no `synthetic_input` event is stored, and those samples are not counted as activity

### Requirement: Software-driven activity raises a synthetic_input event
<!-- source: B37 -->
Once the alert is back, after a batch is stored, the API SHALL raise a tamper event `synthetic_input` for the device when any stored bucket of that batch has `synthetic_samples` of at least `syntheticAlertSamples`, whatever program posted them, or `unattributed_samples` of at least `unattributedAlertSamples`.

#### Scenario: A script keeps the employee active
- **WHEN** a batch holds a bucket with 12 synthetic samples from `python3.11`
- **THEN** a `synthetic_input` event is stored for the device with that bucket in its detail

#### Scenario: Remote support raises it too
- **WHEN** a bucket's 12 synthetic samples all came from `com.apple.screensharing.agent`
- **THEN** a `synthetic_input` event is stored: there is no allow-list, and an admin resolves it

#### Scenario: Below the threshold
- **WHEN** a bucket has 1 synthetic sample and 0 unattributed samples
- **THEN** no event is raised

### Requirement: The event names the worst bucket and is delivered like any tamper event
<!-- source: B37 -->
The event's `detail` SHALL hold the worst qualifying bucket's `bucket_start`, its counts and sources, and how many buckets of the batch qualified. It SHALL be delivered like any other tamper event, to the alert types the company chose.

#### Scenario: Two buckets qualify
- **WHEN** one batch has buckets with 4 and 12 synthetic samples
- **THEN** the detail names the bucket with 12 and says 2 buckets qualified

### Requirement: One open synthetic_input event per device
<!-- source: B37 -->
While a device has an unresolved `synthetic_input` event, a new finding SHALL add one to that event's `repeat_count` and SHALL NOT store another event or send another alert. Once it is resolved, the next finding SHALL raise a new event.

#### Scenario: A jiggler runs all day
- **WHEN** six batches in a row qualify and no admin resolved the first event
- **THEN** one `synthetic_input` event exists with `repeat_count` 6

### Requirement: Agents cannot send synthetic_input
<!-- source: B37 · D46 -->
`POST /v1/agents/tamper` with `event_type` `synthetic_input` SHALL answer `422`, as for `duplicate_device_id`.

#### Scenario: A forged event
- **WHEN** a device sends a tamper event of type `synthetic_input`
- **THEN** the API answers `422` and stores nothing
