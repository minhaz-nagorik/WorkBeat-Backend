> **Read first — this task list is not the requirement.**
> Capabilities: `agent-publishing`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show release-agents-from-r2`.

## 1. Storage

- [x] 1.1 `storage.ts`: the `agents` bucket is R2 keys `agents/` + path; daily-stable `GET`; size and SHA-256 read from R2
- [x] 1.2 Remove `/v1/storage/agents/*` and the local package storage
- [x] 1.3 `scripts/agents-to-r2.ts`: copy `STORAGE_DIR/agents` to R2, skip same-size objects
- [x] 1.4 `scripts/upload-agent.ts` (`pnpm upload-agent`): developers upload a build to its key, never over an existing one
- [x] 1.5 `upload-agent` takes the Mac Setup kit: the package inside goes to `agents/`, the kit to `setup/WorkBeat-Setup-mac.zip`; the package's own version must equal the one typed
- [x] 1.6 `upload-agent` refuses a Mac package the agent would refuse: `pkgutil --check-signature` must show a Developer ID Installer leaf of team `37Q2WF67T5` and `spctl --assess --type install` must say `source=Notarized Developer ID` (Mac CHANGELOG 143); unit test `upload-agent.test.ts`

## 2. Publishing

- [x] 2.1 `POST /v1/staff/agent-releases` takes `platform`, `version`, `release_notes`; finds the package(s), hashes them, `min_supported` = `version`
- [x] 2.2 Remove `POST /v1/staff/agent-releases/upload-url`
- [x] 2.3 `smoke:portal` release section (written; not yet run against a live API with R2)
- [x] 2.4 Migration 0026: drop `agent_releases_macos_signed`, which refused every macOS publish (found in the local update test, 2 Dec)

## 2b. One agent per platform, no withdraw (B41)

- [x] 2.5 Migration 0027: drop `agent_releases.arch` and `withdrawn_at` (withdrawn rows and duplicate Windows rows removed first, pending withdraw requests cancelled); `UNIQUE (product, platform, version)`
- [x] 2.6 Publish, package choice, downloads and `upload-agent` by platform only; keys `agents/{platform}/{version}/`
- [x] 2.8 A publish must be above the platform's newest release (409 on `version`)
- [x] 2.7 Remove the withdraw route and its approval entry; smoke, self-checks, API docs

## 2c. Update link on request, Mac only (B42)

- [x] 2.9 `GET /v1/agents/update-package`: device key, macOS only, JSON with a 300-second link signed at the request; `Storage.signPackage`
- [x] 2.10 Unit test of the short link; agent contract, staff/agent docs, B42
- [x] 2.12 B43: `GET /v1/agents/update-package/{os}` for `macos` and `windows`, the old route removed; Windows releases are `WorkBeatSetup.exe` (`packagePath`, `upload-agent`, smoke scripts, docs)
- [ ] 2.13 Run `pnpm smoke` and `pnpm smoke:portal` against a database with the B43 routes
- [ ] 2.11 Once no Mac reports a version from before Mac CHANGELOG 147, stop sending `update_package_url` to Macs

## 3. Checks and docs

- [x] 3.1 Unit tests: stable R2 URL, agents key
- [x] 3.2 `openspec validate release-agents-from-r2 --strict`, build, tests
- [x] 3.3 B40; `docs/operations/upload-agent-to-r2.md`; deploy note (run the copy script first)
