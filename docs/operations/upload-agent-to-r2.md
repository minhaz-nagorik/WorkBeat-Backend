# Releasing a new agent version

Two steps, by two people (B40):

1. **A developer uploads the build to R2**, at a fixed name that contains the version.
2. **A WorkBeat admin publishes the version** in WorkBeat Admin → Agent releases, entering only the
   platform and the version. The API finds the file, reads its size and SHA-256, and makes it the
   required version: every older agent of that platform updates itself on its next policy fetch.
   Publishing waits for a second staff member's approval.

| Platform | R2 key (screenshots bucket) |
|---|---|
| Mac | `agents/macos/universal/{version}/WorkBeat.pkg` |
| Windows x64 | `agents/windows/x64/{version}/WorkBeat.msi` |
| Windows ARM64 | `agents/windows/arm64/{version}/WorkBeat.msi` |

`{version}` is `x.y.z` and **must be the version the build itself reports**. A build that reports a lower
version than its key will be installed again and again.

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

### Windows

Use the release MSI for each architecture. Upload only the MSI, never a kit zip.

---

## 2. Upload

From the backend, with its own R2 keys in `apps/api/.env`:

```bash
cd WorkBeat-Backend/apps/api
pnpm upload-agent /path/to/WorkBeat.pkg macos 1.4.0
pnpm upload-agent /path/to/WorkBeat-x64.msi windows 1.4.0 x64
pnpm upload-agent /path/to/WorkBeat-arm64.msi windows 1.4.0 arm64
```

It uploads to the key from the table, refuses a version that is already in R2, and prints the size and
SHA-256. Then tell the admin the platform and version.

**Alternative, no terminal:** Cloudflare dashboard → R2 → the screenshots bucket → create the folders of
the key exactly → Upload `WorkBeat.pkg` / `WorkBeat.msi`. The dashboard limit is 300 MB per file, and it
does not stop you replacing a published file, so check the version first.

---

## 3. Publish (admin)

WorkBeat Admin → Agent releases → enter the platform and version → a second staff member approves.
`422` on `version` means no file is at the key. `409` means that version is already published.

Withdrawing a release stops computers that have not updated yet; computers already on it stay on it. To
undo a bad build, upload a fixed one under a higher version and publish that.
