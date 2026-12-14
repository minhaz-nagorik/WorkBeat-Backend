## Why

The website's download buttons served whatever sat at the fixed keys `setup/WorkBeat-Setup-{mac|windows}.zip`.
Nothing tied those files to the release staff published. Between about 1 and 9 Dec 2026 the Windows kit there was a
hand-uploaded 1.0.37 build (product owner, 14 Dec 2026). PCs that installed it report 1.0.37, above every published
release, so they never update. `upload-agent` also replaces the kit the moment a version is uploaded, before it is
published, so the website can still run ahead of Admin.

## What Changes

- `upload-agent` writes each version's kit at its own key, `setup/{platform}/{version}/WorkBeat-Setup-{mac|windows}.zip`,
  never the fixed keys. A Mac upload needs the Setup kit; a bare `.pkg` is refused (it would have no kit to publish).
- Publishing a version needs its kit in R2, as it already needs its package: `422 VALIDATION_FAILED` otherwise.
- `GET /v1/setup/{os}` redirects to the kit of the platform's newest published release; with none published it
  answers `404 NOT_FOUND`.
- The manual kit upload guide (`release-kits/UPLOAD-TO-R2.md`, outside this repository) is withdrawn.
- Agents: unchanged.

## Capabilities

### Modified Capabilities

- `public-setup-kits`: the download serves the published version's kit.
- `agent-publishing`: a publish needs the version's kit.

## Impact

- Code: `install.controller.ts`, `portal/staff.controller.ts`, `storage.ts` (`setupKitPath`), `scripts/upload-agent.ts`,
  `scripts/windows-setup.ts`.
- Operations: the current kits are copied once to their versioned keys; `docs/operations/upload-agent-to-r2.md`.
- No migration.
