> **Read first — this task list is not the requirement.**
> Capabilities: `public-setup-kits`
> The requirements are in [`specs/`](specs/). Run `cd docs && openspec show public-setup-kits`.

## 1. Public setup kits

- [x] 1.1 `GET /v1/setup/{os}` redirect to a presigned R2 link, with a test
- [ ] 1.2 Upload `setup/WorkBeat-Setup-mac.zip` and `setup/WorkBeat-Setup-windows.zip` to the screenshots bucket
- [x] 1.3 Office IP allowlist (`SETUP_KIT_ALLOWED_IPS`), with a test
- [x] 1.4 The Windows kit holds `WorkBeatSetup.exe` and `WorkBeatUninstaller.exe`; `upload-agent` refuses without the Uninstaller, with a test
