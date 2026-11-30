## 1. Build

- [x] 1.1 Migration 0023: `changes.company_id` nullable; staff resources and actions; RLS policy so staff rows are read and written only in `staff` scope and company rows never are; self-check
- [x] 1.2 Staff approval route list and dry-run deferral in `staffUser` (`changes.ts`, `auth.ts`), reusing the company replay
- [x] 1.3 `/v1/staff/changes` routes, self-decision rule, emails
- [x] 1.4 Smoke checks: two staff, one staff, self-approve `403`, replay as approver, failed replay
- [x] 1.5 Admin console: staff Approvals page, `202` handling on staff write pages (WorkBeat-Admin)
