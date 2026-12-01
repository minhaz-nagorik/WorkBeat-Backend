import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstallController } from './install.controller';
import { Storage } from './storage';

const storage = new Storage('/tmp/x', Buffer.alloc(32, 7).toString('base64'), { endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'shots' });
const ctl = new InstallController({} as any, storage);
const req = { protocol: 'https', host: 'api.x' } as any;
const res = () => { const r: any = { headers: {}, header(k: string, v: string) { r.headers[k] = v; return r; }, redirect(url: string, code: number) { r.url = url; r.code = code; return r; } }; return r; };

test('setup kit redirects to a short presigned R2 link for its fixed key only', () => {
  for (const [os, key] of [['mac', 'WorkBeat-Setup-mac.zip'], ['windows', 'WorkBeat-Setup-windows.zip']]) {
    const r = ctl.setupKit(os, req, res()) as any;
    const u = new URL(r.url);
    assert.equal(r.code, 302);
    assert.equal(r.headers['Cache-Control'], 'no-store');
    assert.equal(u.pathname, `/shots/setup/${key}`);
    assert.ok(Number(u.searchParams.get('X-Amz-Expires')) <= 600);
  }
  for (const os of ['linux', 'constructor', '..%2Fc', '']) assert.throws(() => ctl.setupKit(os, req, res()), { code: 'NOT_FOUND' });
});
