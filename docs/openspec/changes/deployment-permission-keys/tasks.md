> **Read first — this task list is not the requirement.**
> Capabilities: `install-key-access`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show deployment-permission-keys`.

## 1. API

- [x] 1.1 Licence, reveal and setup routes need `deployment`; `portalUser(..., { direct: true })` skips approval for the three POSTs
- [x] 1.2 `SITE_ORIGINS` config and an `onRequest` CORS hook limited to the five routes
- [x] 1.3 `smoke:portal` checks the deployment role reads both keys
