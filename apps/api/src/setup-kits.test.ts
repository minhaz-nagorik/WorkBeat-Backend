import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstallController } from './install.controller';
import { Storage } from './storage';

const storage = new Storage({ endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'shots' });
// agent_releases as newestRelease reads it: published versions per platform, unsorted.
const releases: Record<string, string[]> = { macos: ['1.0.2', '1.0.10', '1.0.3'], windows: ['1.0.36', '1.0.35'] };
const db = { tx: (fn: any) => fn({ query: async (_sql: string, [os]: string[]) => ({ rows: (releases[os] ?? []).map((version) => ({ version })) }) }) };
const kits = new Set(['setup/macos/1.0.10/WorkBeat-Setup-mac.zip', 'setup/windows/1.0.36/WorkBeat-Setup-windows.zip']);
storage.size = async (_bucket: string, path: string) => (kits.has(path) ? 1 : null); // R2 HEAD
const ctl = new InstallController(db as any, storage);
const req = (ip: string) => ({ protocol: 'https', host: 'api.x', ip }) as any;
const res = () => { const r: any = { headers: {}, header(k: string, v: string) { r.headers[k] = v; return r; }, redirect(url: string, code: number) { r.url = url; r.code = code; return r; } }; return r; };

test('setup kit redirects an office IP to a short presigned R2 link for the newest published version only', async () => {
  process.env.SETUP_KIT_ALLOWED_IPS = ' 203.0.113.7 , 2001:db8::1';
  for (const [os, key, ip] of [['mac', 'macos/1.0.10/WorkBeat-Setup-mac.zip', '203.0.113.7'],
    ['windows', 'windows/1.0.36/WorkBeat-Setup-windows.zip', '::ffff:203.0.113.7'], ['mac', 'macos/1.0.10/WorkBeat-Setup-mac.zip', '2001:db8::1']]) {
    const r = await ctl.setupKit(os, req(ip), res()) as any;
    const u = new URL(r.url);
    assert.equal(r.code, 302);
    assert.equal(r.headers['Cache-Control'], 'no-store');
    assert.equal(u.pathname, `/shots/setup/${key}`);
    assert.ok(Number(u.searchParams.get('X-Amz-Expires')) <= 600);
  }
  for (const os of ['linux', 'constructor', '..%2Fc', '', 'macos']) await assert.rejects(ctl.setupKit(os, req('203.0.113.7'), res()), { code: 'NOT_FOUND' });
});

test('setup kit is 404 while the platform has no published release', async () => {
  process.env.SETUP_KIT_ALLOWED_IPS = '203.0.113.7';
  releases.windows = [];
  await assert.rejects(ctl.setupKit('windows', req('203.0.113.7'), res()), { status: 404, code: 'NOT_FOUND' });
  releases.windows = ['1.0.36', '1.0.35'];
});

test('setup kit is 404, never a link, when the published version has no kit', async () => {
  process.env.SETUP_KIT_ALLOWED_IPS = '203.0.113.7';
  kits.delete('setup/windows/1.0.36/WorkBeat-Setup-windows.zip');
  await assert.rejects(ctl.setupKit('windows', req('203.0.113.7'), res()), { status: 404, code: 'NOT_FOUND' });
  kits.add('setup/windows/1.0.36/WorkBeat-Setup-windows.zip');
});

test('setup kit refuses any other IP, and everyone when no office IP is set', async () => {
  process.env.SETUP_KIT_ALLOWED_IPS = '203.0.113.7';
  const r = res();
  await assert.rejects(ctl.setupKit('mac', req('198.51.100.9'), r), { status: 403, code: 'FORBIDDEN' });
  assert.equal(r.headers['Access-Control-Allow-Origin'], '*');
  await assert.rejects(ctl.setupKit('mac', req('203.0.113.70'), res()), { code: 'FORBIDDEN' });
  delete process.env.SETUP_KIT_ALLOWED_IPS;
  await assert.rejects(ctl.setupKit('mac', req('203.0.113.7'), res()), { code: 'FORBIDDEN' });
});
