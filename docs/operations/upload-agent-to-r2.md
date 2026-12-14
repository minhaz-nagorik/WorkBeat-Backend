# Releasing a new agent version

Two steps, by two people (B40):

1. **A developer uploads the build to R2**, at a fixed name that contains the version.
2. **A WorkBeat admin publishes the version** in WorkBeat Admin → Agent releases, entering only the
   platform and the version. The API finds the file, reads its size and SHA-256, and makes it the
   required version: every older agent of that platform updates itself on its next policy fetch.
   Publishing waits for a second staff member's approval.

There is one agent per platform (B41): one `.pkg` for every Mac and one `WorkBeatSetup.exe` for every Windows
computer. Setup carries the x64 and ARM64 MSIs and installs the PC's own (B43).

| Platform | R2 key (screenshots bucket) |
|---|---|
| Mac | `agents/macos/{version}/WorkBeat.pkg` |
| Windows | `agents/windows/{version}/WorkBeatSetup.exe` |

`{version}` is `x.y.z` and **must be the version the build itself reports**. A build that reports a lower
version than its key would be installed three times on every Mac and then given up (`install_gave_up`).

**Never replace a file after its version is published.** The agents check the SHA-256 recorded at publish
and refuse anything else. A fixed build needs a new version number.

---

## 1. Build and check

### Mac

```bash
cd WorkBeat-Mac-Agent && scripts/build-pkg.sh Release     # → .build/pkg/WorkBeat.pkg
pkgutil --check-signature .build/pkg/WorkBeat.pkg           # must name Developer ID Installer (37Q2WF67T5)
spctl -a -vv -t install .build/pkg/WorkBeat.pkg             # must say source=Notarized Developer ID
```

Then build the Setup kit (`scripts/build-setup.sh`, which puts the package inside `WorkBeat Setup.app`) and zip
the app with `ditto -c -k --sequesterRsrc --keepParent`, never `zip`. Upload that zip: a `.pkg` alone is refused.

### Windows

Use the release `WorkBeatSetup.exe` from `installer/build.ps1` (it holds both MSIs). Upload only that exe, never a
kit zip or an MSI alone.

---

## 2. Upload

From the backend, with its own R2 keys in `apps/api/.env` (on a Mac for a Mac build; any OS for Windows):

```bash
cd WorkBeat-Backend/apps/api
pnpm upload-agent "/path/to/WorkBeat Setup.zip" macos 1.4.0     # Mac: always the Setup kit
pnpm upload-agent /path/to/WorkBeatSetup.exe windows 1.4.0
```

**The Mac Setup kit serves both cases with one upload.** The kit carries `WorkBeat.pkg` inside
`WorkBeat Setup.app/Contents/Resources/`. The command takes it out and uploads:

| File | R2 key | Used by |
|---|---|---|
| the package from inside the kit | `agents/macos/{version}/WorkBeat.pkg` | existing Macs, when they update themselves |
| the whole kit | `setup/macos/{version}/WorkBeat-Setup-mac.zip` | new Macs, from the website's download |

A bare `WorkBeat.pkg` is refused: publishing needs the version's kit, so it could never be published.

**Windows works the same way from the exe.** Keep `WorkBeatUninstaller.exe` in the same folder as
`WorkBeatSetup.exe`. The command uploads `WorkBeatSetup.exe` to `agents/windows/{version}/WorkBeatSetup.exe` for
existing PCs, then zips it together with `WorkBeatUninstaller.exe` (stored) and uploads the zip to
`setup/windows/{version}/WorkBeat-Setup-windows.zip`, the website's download for new PCs. It runs on any OS.

**Nothing uploaded reaches a computer until it is published.** The website's download
(`GET /v1/setup/{mac|windows}`) serves only the kit of the newest *published* version, and installed agents
update only to a published version. No key is ever replaced: a fixed build needs a new version number.

The command refuses:

- a version already in R2 (its package or its kit);
- a package whose own version (set from `agentVersion` by `build-pkg.sh`) is not the version typed, since
  such a build would be installed three times on every Mac and then given up (`install_gave_up`);
- a `WorkBeatSetup.exe` whose `ProductVersion` (set by `build.ps1 -Version`) is not the version typed: every PC
  would refuse it as not newer and stay outdated;
- a Mac package that is not signed with WorkBeat's Developer ID Installer certificate (team `37Q2WF67T5`)
  or not notarized: it runs the same `pkgutil` and `spctl` checks as the Mac agent, so a package every Mac
  would refuse is never uploaded and no version is spent on it;
- a `.zip` that is not a Setup kit.
- a `WorkBeatSetup.exe` with no `WorkBeatUninstaller.exe` beside it, or an Uninstaller of another version,
  before uploading anything;
- a Mac `.pkg` on its own (use the Setup kit).

It prints the size and SHA-256 of what it uploaded. Then tell the admin the platform and version.

**Never upload by hand** (Cloudflare dashboard, scripts, the old `release-kits` steps). Only `upload-agent`
checks that every file is the version typed; a hand-uploaded kit put a 1.0.37 build on PCs in December 2026.

---

## 3. Publish (admin)

WorkBeat Admin → Agent releases → enter the platform and version → a second staff member approves.
`422` on `version` means the package or its Setup kit is not at its key.
Once published, the website's download serves this version at once. `409` means that version is already published.

Only the newest version of each platform is supported, and a release cannot be withdrawn (B41). To undo a
bad build, upload a fixed one under a higher version and publish that: every computer moves to it.
