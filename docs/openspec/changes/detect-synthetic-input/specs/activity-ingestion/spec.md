## ADDED Requirements

### Requirement: A bucket may carry its input origin
<!-- source: B37 · agent ADR 0022 -->
The API SHALL accept on each activity bucket an optional `input_origin` with `measured_samples`, `synthetic_samples`, `unattributed_samples` and `synthetic_sources` (at most 10 entries of `source` and `events`), and SHALL store the counts and sources with the bucket. A bucket upserted again SHALL replace its input origin with the new one.

#### Scenario: A bucket from a jiggler
- **WHEN** a bucket arrives with `input_origin` `{measured_samples: 18, synthetic_samples: 12, unattributed_samples: 0, synthetic_sources: [{source: "com.example.jiggler", events: 480}]}`
- **THEN** the stored bucket holds those counts and that source

#### Scenario: An older agent
- **WHEN** a bucket arrives without `input_origin`
- **THEN** it is stored with `measured_samples` 0 and no sources

### Requirement: An invalid input origin is ignored, never refused
<!-- source: B37 -->
An `input_origin` with a negative count, with `synthetic_samples` plus `unattributed_samples` above `measured_samples`, or with `measured_samples` above `active_samples` (only active samples are measured), SHALL be treated as absent, and the batch MUST NOT be refused for it.

#### Scenario: An impossible origin
- **WHEN** a bucket's `input_origin` has `synthetic_samples` 15 and `measured_samples` 10
- **THEN** the bucket is stored without an input origin and the batch is accepted
