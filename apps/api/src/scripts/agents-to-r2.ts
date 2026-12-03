// One-off for B40, run on the API host before deploying it: copies every package under STORAGE_DIR/agents to
// R2 at agents/ + the same path, so each existing release's storage_path keeps working. Skips an object R2
// already holds with the same size, so it can be run again. Never prints a signed URL.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { presign } from '../storage';

const e = process.env as Record<string, string>;
const root = join(e.STORAGE_DIR ?? './storage', 'agents');
const url = (method: string, key: string) => presign({ method, host: new URL(e.R2_ENDPOINT).host, path: `/${e.R2_SCREENSHOTS_BUCKET}/${key}`,
  region: 'auto', accessKeyId: e.R2_ACCESS_KEY_ID, secretAccessKey: e.R2_SECRET_ACCESS_KEY, date: new Date(), expires: 3600 });

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith('.part') ? [] : [join(dir, d.name)]));

async function main() {
  let copied = 0, skipped = 0;
  for (const file of statSync(root, { throwIfNoEntry: false }) ? files(root) : []) {
    const key = `agents/${relative(root, file).split('\\').join('/')}`;
    const size = statSync(file).size;
    const head = await fetch(url('HEAD', key), { method: 'HEAD' });
    if (head.ok && Number(head.headers.get('content-length')) === size) { skipped++; continue; }
    const put = await fetch(url('PUT', key), { method: 'PUT', body: createReadStream(file) as any, duplex: 'half',
      headers: { 'content-length': String(size) } } as RequestInit);
    if (!put.ok) throw new Error(`${key}: R2 PUT ${put.status}`);
    console.log('copied', key, size);
    copied++;
  }
  console.log(`done: ${copied} copied, ${skipped} already in R2`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
