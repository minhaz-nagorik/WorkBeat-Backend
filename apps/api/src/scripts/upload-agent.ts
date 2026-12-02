// Uploads an agent build to R2 where staff publishing looks for it (B40, docs/operations/upload-agent-to-r2.md):
//   pnpm upload-agent <WorkBeat Setup kit .zip | WorkBeat.pkg> macos <x.y.z>
//   pnpm upload-agent <file.msi> windows <x.y.z> <x64|arm64>
// A Mac Setup kit carries the agent package (Mac CHANGELOG 140): the package goes to agents/ for updates and the
// kit to setup/WorkBeat-Setup-mac.zip for new installs, so one upload serves both. The package key is never
// replaced (agents refuse any other hash); the kit key is, each release. On a Mac the build's own version must
// equal <x.y.z>, or the agent would install it again and again. Uses the API's R2 keys from .env; never prints
// a signed URL.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { presign } from '../storage';

const [file, platform, version, arch = platform === 'macos' ? 'universal' : ''] = process.argv.slice(2);
const usage = 'usage: pnpm upload-agent <Setup .zip | .pkg> macos <x.y.z> | pnpm upload-agent <file.msi> windows <x.y.z> <x64|arm64>';
export const MAC_KIT_KEY = 'setup/WorkBeat-Setup-mac.zip'; // SETUP_KITS in install.controller.ts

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

async function main() {
  if (!file || !/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(usage);
  if (!(platform === 'macos' ? arch === 'universal' : platform === 'windows' && ['x64', 'arm64'].includes(arch))) throw new Error(usage);
  const lower = file.toLowerCase();
  const kit = platform === 'macos' && lower.endsWith('.zip');
  const ext = platform === 'macos' ? '.pkg' : '.msi';
  if (!kit && !lower.endsWith(ext)) throw new Error(platform === 'macos' ? 'macos needs the Setup kit .zip or a .pkg' : 'windows needs a .msi file');
  const key = `agents/${platform}/${arch}/${version}/WorkBeat${ext}`; // packagePath in staff.controller.ts
  if (await exists(key)) throw new Error(`${key} already exists: build with a new version number`);

  const work = mkdtempSync(join(tmpdir(), 'workbeat-upload-'));
  try {
    let pkg = file;
    if (kit) {
      execFileSync('/usr/bin/ditto', ['-x', '-k', file, join(work, 'kit')]);
      pkg = kitPackage(join(work, 'kit')).pkg;
    }
    if (platform === 'macos') {
      if (process.platform !== 'darwin') throw new Error('run this on a Mac: it reads the version inside the package');
      const inside = packageVersion(pkg, work);
      if (inside !== version) throw new Error(`the package installs ${inside}, not ${version}: rebuild with agentVersion ${version}`);
    }
    await put(pkg, key, 'application/octet-stream');
    if (kit) await put(file, MAC_KIT_KEY, 'application/zip');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`Now publish ${platform} ${version} in WorkBeat Admin → Agent releases.` +
    (kit ? ' New Macs installed with Setup already get it.' : ''));
}

if (require.main === module) main().catch((err) => { console.error(err.message); process.exit(1); });
