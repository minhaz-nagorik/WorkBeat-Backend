## 1. Schema

- [x] 1.1 `0022_input_origin.sql`: bucket columns and checks, `synthetic_input` event type and alert type; self-check `db/tests/0022_input_origin_test.sql`.

## 2. API

- [x] 2.1 `contract.ts`: `input_origin` on buckets (invalid → absent); limits `syntheticAlertSamples`, `unattributedAlertSamples`.
- [x] 2.2 Ingest stores and upserts the origin.
- [x] 2.3 `synthetic-input.ts`: finding, one open event per device, alert after commit; unit tests.
- [x] 2.4 `synthetic_input` in alert types; mail label.

## 3. Docs

- [x] 3.1 B37; `agent-contract.md`.
- [x] 3.2 Admin console: label, report wording (WorkBeat-Admin-Console).
- [x] 3.3 Reports subtract synthetic samples from activity (product owner, 29 Nov 2026).
