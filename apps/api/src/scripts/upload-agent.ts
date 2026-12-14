// Uploads an agent build to R2 where staff publishing looks for it (B40, docs/operations/upload-agent-to-r2.md):
//   pnpm upload-agent <WorkBeat Setup kit .zip> macos <x.y.z>
//   pnpm upload-agent <WorkBeatSetup.exe> windows <x.y.z>
// One package per platform serves every computer of it (B41). On Windows that is WorkBeat Setup, which carries the
// x64 and ARM64 MSIs and installs the one for the PC's own architecture (B43). A Mac Setup kit carries the agent package (Mac
// CHANGELOG 140): the package goes to agents/ for updates and the kit to setup/macos/<x.y.z>/ for new installs;
// WorkBeatSetup.exe likewise goes to agents/ and, zipped with the WorkBeatUninstaller.exe beside it, to setup/windows/<x.y.z>/.
// The website serves only the published version's kit (serve-published-setup-kits), so an upload reaches nobody until published.
// Every version must equal <x.y.z>: the Mac package's, the Setup's and the Uninstaller's. No key is ever replaced
// (agents refuse any other hash). A Mac package must also pass the Mac agent's own check (Developer ID Installer of
// MAC_TEAM_ID, notarized; Mac CHANGELOG 143), or every Mac would refuse it and the version would be spent. Uses the
// API's R2 keys from .env; never prints a signed URL.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { presign, setupKitPath } from '../storage';
import { setupVersion, WINDOWS_KIT_ENTRY, WINDOWS_UNINSTALLER, zipSetup } from './windows-setup';

const [file, platform, version, extra] = process.argv.slice(2);
const usage = 'usage: pnpm upload-agent <Setup kit .zip> macos <x.y.z> | pnpm upload-agent <WorkBeatSetup.exe> windows <x.y.z>';
export const MAC_TEAM_ID = '37Q2WF67T5'; // updatePackageTeamID in the Mac agent's shared/constants.json

const e = process.env as Record<string, string>;
const url = (method: string, key: string) => presign({ method, host: new URL(e.R2_ENDPOINT).host, path: `/${e.R2_SCREENSHOTS_BUCKET}/${key}`,
  region: 'auto', accessKeyId: e.R2_ACCESS_KEY_ID, secretAccessKey: e.R2_SECRET_ACCESS_KEY, date: new Date(), expires: 3600 });

async function exists(key: string) {
  const head = await fetch(url('HEAD', key), { method: 'HEAD' });
  if (head.ok) return true;
  if (head.status !== 404) throw new Error(`R2 HEAD ${head.status}`);
  return false;
}

async function put(path: string, key: string, type: string) {
  const size = statSync(path).size;
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  const r = await fetch(url('PUT', key), { method: 'PUT', body: createReadStream(path) as any, duplex: 'half',
    headers: { 'content-length': String(size), 'content-type': type } } as RequestInit);
  if (!r.ok) throw new Error(`R2 PUT ${key}: ${r.status}`);
  console.log(`uploaded ${key}\n  size   ${size}\n  sha256 ${hash.digest('hex')}`);
}

/** The package inside an unzipped Setup kit: exactly one `*.app/Contents/Resources/WorkBeat.pkg`. */
export function kitPackage(dir: string): { app: string; pkg: string } {
  const apps = readdirSync(dir).filter((n) => n.endsWith('.app') && existsSync(join(dir, n, 'Contents/Resources/WorkBeat.pkg')));
  if (apps.length !== 1) throw new Error('the zip is not a WorkBeat Setup kit: no single Setup app with WorkBeat.pkg inside');
  return { app: join(dir, apps[0]), pkg: join(dir, apps[0], 'Contents/Resources/WorkBeat.pkg') };
}

/** The version a package installs: its component's PackageInfo `version` (build-pkg.sh sets it from agentVersion). */
export function packageVersion(pkg: string, work: string): string {
  const out = join(work, 'expanded');
  execFileSync('/usr/sbin/pkgutil', ['--expand', pkg, out]);
  const component = readdirSync(out).find((n) => n.endsWith('.pkg') && existsSync(join(out, n, 'PackageInfo')));
  const info = component ? readFileSync(join(out, component, 'PackageInfo'), 'utf8') : '';
  const v = /<pkg-info\b[^>]*\sversion="([^"]+)"/.exec(info)?.[1];
  if (!v) throw new Error('cannot read the version inside the package');
  return v;
}

/** Mac `PackageSignature.signedBy`: distribution status, and the leaf is "Developer ID Installer: … (TEAM)". */
export function signedBy(teamId: string, pkgutil: string): boolean {
  const lines = pkgutil.split('\n').map((l) => l.trim());
  const leaf = lines.find((l) => l.startsWith('1. '));
  return lines.includes('Status: signed by a developer certificate issued by Apple for distribution') &&
    !!leaf && leaf.startsWith('1. Developer ID Installer: ') && leaf.endsWith(`(${teamId})`);
}

/** Mac `PackageSignature.notarized`. */
export function notarized(spctl: string): boolean {
  return spctl.includes('source=Notarized Developer ID');
}

/** Exit status and stdout + stderr together, as the Mac agent reads them: spctl writes its verdict to stderr
 *  even when it accepts, so success must keep stderr too. */
function run(tool: string, args: string[]): { ok: boolean; out: string } {
  const r = spawnSync(tool, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/** Refuses a package the Mac agent would refuse: the same pkgutil and spctl checks it runs before installing. */
export function checkMacSignature(pkg: string): void {
  const sig = run('/usr/sbin/pkgutil', ['--check-signature', pkg]);
  if (!sig.ok || !signedBy(MAC_TEAM_ID, sig.out)) {
    throw new Error(`the package is not signed with a Developer ID Installer certificate of team ${MAC_TEAM_ID}; ` +
      `every Mac would refuse it. pkgutil says:\n${sig.out.trim()}`);
  }
  const gk = run('/usr/sbin/spctl', ['--assess', '--type', 'install', '-vv', pkg]);
  if (!gk.ok || !notarized(gk.out)) {
    throw new Error('the package is not notarized; every Mac would refuse it. ' +
      `Notarize and staple it (xcrun notarytool submit … --wait; xcrun stapler staple WorkBeat.pkg). spctl says:\n${gk.out.trim()}`);
  }
}

async function main() {
  if (!file || !/^\d+\.\d+\.\d+$/.test(version ?? '') || !['macos', 'windows'].includes(platform) || extra) throw new Error(usage);
  const lower = file.toLowerCase();
  const kit = platform === 'macos';
  const name = platform === 'macos' ? 'WorkBeat.pkg' : 'WorkBeatSetup.exe';
  // Publishing needs the version's website kit (serve-published-setup-kits), so a bare .pkg would be a version nobody can publish.
  if (!lower.endsWith(kit ? '.zip' : '.exe')) throw new Error(kit ? 'macos needs the Setup kit .zip' : 'windows needs WorkBeatSetup.exe');
  // The website's Windows kit also carries the Uninstaller, from the Setup's own folder: refuse before uploading anything.
  const uninstaller = join(dirname(file), WINDOWS_UNINSTALLER);
  if (platform === 'windows' && !existsSync(uninstaller)) throw new Error(`${WINDOWS_UNINSTALLER} must be beside ${file}: the website's kit ships both`);
  const key = `agents/${platform}/${version}/${name}`; // packagePath in staff.controller.ts
  if (await exists(key)) throw new Error(`${key} already exists: build with a new version number`);
  const kitKey = setupKitPath(platform as 'macos' | 'windows', version);
  if (await exists(kitKey)) throw new Error(`${kitKey} already exists: build with a new version number`);

  const work = mkdtempSync(join(tmpdir(), 'workbeat-upload-'));
  try {
    let pkg = file;
    if (kit) {
      execFileSync('/usr/bin/ditto', ['-x', '-k', file, join(work, 'kit')]);
      pkg = kitPackage(join(work, 'kit')).pkg;
    }
    if (platform === 'macos') {
      if (process.platform !== 'darwin') throw new Error('run this on a Mac: it reads the version and signature of the package');
      const inside = packageVersion(pkg, work);
      if (inside !== version) throw new Error(`the package installs ${inside}, not ${version}: rebuild with agentVersion ${version}`);
      checkMacSignature(pkg);
    } else {
      // The agent installs only a Setup newer than itself: a Setup built as another version would be refused by every PC.
      const inside = setupVersion(file);
      if (inside !== version) throw new Error(`WorkBeatSetup.exe is version ${inside ?? 'unknown'}, not ${version}: rebuild with build.ps1 -Version ${version}`);
      const un = setupVersion(uninstaller);
      if (un !== version) throw new Error(`${WINDOWS_UNINSTALLER} is version ${un ?? 'unknown'}, not ${version}: take it from the same build`);
    }
    await put(pkg, key, 'application/octet-stream');
    if (kit) await put(file, kitKey, 'application/zip');
    else { // The website's download (public-setup-kits): the same Setup and the Uninstaller, zipped.
      const zip = join(work, 'WorkBeat-Setup-windows.zip');
      await zipSetup([{ path: file, name: WINDOWS_KIT_ENTRY }, { path: uninstaller, name: WINDOWS_UNINSTALLER }], zip);
      await put(zip, kitKey, 'application/zip');
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`Now publish ${platform} ${version} in WorkBeat Admin → Agent releases. ` +
    'Until then the website keeps serving the published version, and no computer gets this one.');
}

if (require.main === module) main().catch((err) => { console.error(err.message); process.exit(1); });
