// Uploads an agent build to R2 where staff publishing looks for it (B40, docs/operations/upload-agent-to-r2.md):
//   pnpm upload-agent <file> macos <x.y.z>
//   pnpm upload-agent <file> windows <x.y.z> <x64|arm64>
// Refuses a key that already exists: a published file must never change, or every agent refuses its hash.
// Uses the API's own R2 keys from .env. Never prints a signed URL.
import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { presign } from '../storage';

const [file, platform, version, arch = platform === 'macos' ? 'universal' : ''] = process.argv.slice(2);
const usage = 'usage: pnpm upload-agent <file> macos <x.y.z> | pnpm upload-agent <file> windows <x.y.z> <x64|arm64>';

async function main() {
  if (!file || !/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(usage);
  if (!(platform === 'macos' ? arch === 'universal' : platform === 'windows' && ['x64', 'arm64'].includes(arch))) throw new Error(usage);
  const ext = platform === 'macos' ? '.pkg' : '.msi';
  if (!file.toLowerCase().endsWith(ext)) throw new Error(`${platform} needs a ${ext} file`);
  const size = statSync(file).size;

  const e = process.env as Record<string, string>;
  const key = `agents/${platform}/${arch}/${version}/WorkBeat${ext}`; // packagePath in staff.controller.ts
  const url = (method: string) => presign({ method, host: new URL(e.R2_ENDPOINT).host, path: `/${e.R2_SCREENSHOTS_BUCKET}/${key}`,
    region: 'auto', accessKeyId: e.R2_ACCESS_KEY_ID, secretAccessKey: e.R2_SECRET_ACCESS_KEY, date: new Date(), expires: 3600 });

  const head = await fetch(url('HEAD'), { method: 'HEAD' });
  if (head.ok) throw new Error(`${key} already exists: build with a new version number`);
  if (head.status !== 404) throw new Error(`R2 HEAD ${head.status}`);

  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  const put = await fetch(url('PUT'), { method: 'PUT', body: createReadStream(file) as any, duplex: 'half',
    headers: { 'content-length': String(size) } } as RequestInit);
  if (!put.ok) throw new Error(`R2 PUT ${put.status}`);
  console.log(`uploaded ${key}\n  size   ${size}\n  sha256 ${hash.digest('hex')}\nNow publish ${platform} ${version} in WorkBeat Admin → Agent releases.`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
