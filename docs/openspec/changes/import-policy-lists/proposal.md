## Why

Companies moving to WorkBeat arrive with long lists of apps to rate, sites to block and sites to keep private.
Adding them one by one is slow. The product owner asked for the CSV import employees already have (5 Dec 2026).

## What Changes

- New: `POST /v1/productivity-rules/import`, `POST /v1/block-rules/import` and `POST /v1/sensitive-domains/import`,
  each with a read-only `/check`, and `POST /v1/staff/sensitive-domains/import` for WorkBeat's own private sites. They work like the employee import: a `text/csv` body of at most 500 lines and
  2 MiB, every line checked, all or nothing, one approval for a member.
- Each line is checked as the single add route checks one entry. The block-list import takes whole websites only,
  as the single add does (A20).
- The CSV reader moves to `portal/csv-import.ts`, shared by the employee import. No migration: approvals already
  allow `import` on these resources.

## Capabilities

### New Capabilities

- `import-policy-lists`: CSV import of productivity rules, blocked websites and private sites.
