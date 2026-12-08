## Decisions

### A connection is one row, closed once

**Source:** owner, 8 Dec 2026 (contract "Backend rules"), B45.
**Why:** the agent sends the same connection twice, on arrival and on removal, and may resend either
after a lost response. Keying the row on the agent's `id` makes every resend a no-op except the first
removal. Device fields and `connected_at` never change, so the first send is the record.

### A new service run closes the old run's connections as estimates

**Source:** owner, 8 Dec 2026, B46.
**Why:** after a crash or power loss no removal is ever sent. The next start is the latest moment the
device can have been removed, so it becomes `removed_at` with `removed_exact` false. A real removal that
arrives late replaces it; an estimate never replaces a real removal. No run row is stored: a repeated
`usb-runs` finds nothing open from another run, so it closes nothing.

### Resolution in the database

**Source:** B44.
**Why:** the policy, the monitoring-settings `effective` value and any future reader must agree, so one SQL
function, `removable_storage_blocked(employee_id)`, resolves employee, department and company. It runs
with the caller's rights, so row-level security applies.

### Retention by end time

**Source:** B47 (the contract is silent).
**Why:** an open connection is a present fact ("connected now"); only ended ones age out, by
`removed_at`, against the company's `data_retention_days`, like resolved tamper events.
