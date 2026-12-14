> **Read first — this task list is not the requirement.**
> Capabilities: `public-setup-kits`, `agent-publishing`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show serve-published-setup-kits`.

## 1. Published kits only

- [x] 1.1 `setupKitPath(platform, version)` in `storage.ts`
- [x] 1.2 `upload-agent` writes the kit at its versioned key; a Mac upload needs the Setup kit
- [x] 1.3 Publishing refuses a version with no kit, with a smoke check
- [x] 1.4 `GET /v1/setup/{os}` redirects to the newest published release's kit, `404` with none, with a test
- [x] 1.5 `docs/operations/upload-agent-to-r2.md`
- [ ] 1.6 Copy the current R2 kits to their versioned keys; after deploy, delete the fixed keys
