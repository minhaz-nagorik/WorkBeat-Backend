## ADDED Requirements

### Requirement: Software-generated samples are not activity
<!-- source: B37 -->
Every `activity_percent` (activity report and its hours and periods, calendar, timesheet, daily-summaries export, dashboard `today`) SHALL count a bucket's `active_samples` minus its `synthetic_samples` over its `total_samples`. Unattributed samples SHALL still count as active. An employee's presence SHALL NOT read active from a bucket whose only active samples were synthetic.

#### Scenario: A jiggler half the hour
- **WHEN** an hour's buckets hold 120 total samples, 100 active, 60 of them synthetic
- **THEN** that hour's `activity_percent` is 33.3

#### Scenario: An older agent
- **WHEN** buckets carry no input origin
- **THEN** `activity_percent` is unchanged
