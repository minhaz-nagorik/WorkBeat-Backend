import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstallController } from './install.controller';
import { Storage } from './storage';

const storage = new Storage('/tmp/x', Buffer.alloc(32, 7).toString('base64'), { endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'shots' });
const ctl = new InstallController({} as any, storage);
const req = (ip: string) => ({ protocol: 'https', host: 'api.x', ip }) as any;
const res = () => { const r: any = { headers: {}, header(k: string, v: string) { r.headers[k] = v; return r; }, redirect(url: string, code: number) { r.url = url; r.code = code; return r; } }; return r; };

test('setup kit redirects an office IP to a short presigned R2 link for its fixed key only', () => {
  process.env.SETUP_KIT_ALLOWED_IPS = ' 203.0.113.7 , 2001:db8::1';
  for (const [os, key, ip] of [['mac', 'WorkBeat-Setup-mac.zip', '203.0.113.7'], ['windows', 'WorkBeat-Setup-windows.zip', '::ffff:203.0.113.7'], ['mac', 'WorkBeat-Setup-mac.zip', '2001:db8::1']]) {
    const r = ctl.setupKit(os, req(ip), res()) as any;
    const u = new URL(r.url);
    assert.equal(r.code, 302);
    assert.equal(r.headers['Cache-Control'], 'no-store');
    assert.equal(u.pathname, `/shots/setup/${key}`);
    assert.ok(Number(u.searchParams.get('X-Amz-Expires')) <= 600);
  }
  for (const os of ['linux', 'constructor', '..%2Fc', '']) assert.throws(() => ctl.setupKit(os, req('203.0.113.7'), res()), { code: 'NOT_FOUND' });
});

test('setup kit refuses any other IP, and everyone when no office IP is set', () => {
  process.env.SETUP_KIT_ALLOWED_IPS = '203.0.113.7';
  const r = res();
  assert.throws(() => ctl.setupKit('mac', req('198.51.100.9'), r), { status: 403, code: 'FORBIDDEN' });
  assert.equal(r.headers['Access-Control-Allow-Origin'], '*');
  assert.throws(() => ctl.setupKit('mac', req('203.0.113.70'), res()), { code: 'FORBIDDEN' });
  delete process.env.SETUP_KIT_ALLOWED_IPS;
  assert.throws(() => ctl.setupKit('mac', req('203.0.113.7'), res()), { code: 'FORBIDDEN' });
});
