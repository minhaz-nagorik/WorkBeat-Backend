## 1. Database

- [x] 1.1 0035: `agent_upload_notices`, insert and select only for the API
- [x] 1.2 Self-check `db/tests/0035_agent_upload_notices_test.sql`

## 2. API

- [x] 2.1 `Storage.agentKeys()` lists `agents/` in R2 (first 1000 keys)
- [x] 2.2 `/cron/agent-uploads`: unpublished uploads emailed once to enabled staff, after the commit
- [x] 2.3 Tests: package keys only; the email names the platform, version and Agent releases link

## 3. Operations

- [x] 3.1 `workbeat-cron@agent-uploads.timer`, hourly at :15; `db/cron/README.md` and `scheduled-jobs.md`
- [ ] 3.2 Install the timer on the production host
