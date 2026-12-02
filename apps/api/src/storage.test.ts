import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { presign, Storage } from './storage';

test('SigV4 presign matches the AWS S3 documentation example', () => {
  const url = presign({
    method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', region: 'us-east-1',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    date: new Date('2013-05-24T00:00:00Z'), expires: 86400,
  });
  assert.ok(url.endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'), url);
});

const exp = () => Math.floor(Date.now() / 1000) + 300;

test('R2 download link carries both response-* parameters', () => {
  const s = new Storage({ endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b' });
  const u = new URL(s.sign('http://h', 'GET', 'screenshots', 'c/a.jpg', exp(), 'mac-2026-11-17-0930.jpg'));
  assert.equal(u.searchParams.get('response-content-disposition'), 'attachment; filename="mac-2026-11-17-0930.jpg"');
  assert.equal(u.searchParams.get('response-content-type'), 'image/jpeg');
  assert.ok(u.searchParams.get('X-Amz-Signature'));
  assert.throws(() => s.sign('http://h', 'GET', 'screenshots', 'c/a.jpg', exp(), 'a"b.jpg'));
  assert.throws(() => s.sign('http://h', 'GET', 'agents', 'p.pkg', exp(), 'p.pkg'));
  assert.equal(new URL(s.sign('http://h', 'GET', 'screenshots', 'c/a.jpg', exp())).searchParams.get('response-content-disposition'), null);
});

test('agent package links are R2 GETs under agents/, the same all day (B40, B16)', (t) => {
  const s = new Storage({ endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b' });
  const day = Date.UTC(2026, 11, 2) / 1000, exp = day + 2 * 86400;
  t.mock.timers.enable({ apis: ['Date'], now: (day + 9 * 3600) * 1000 });
  const morning = s.sign('http://h', 'GET', 'agents', 'macos/1.4.0/WorkBeat.pkg', exp);
  t.mock.timers.setTime((day + 17 * 3600) * 1000);
  const evening = s.sign('http://h', 'GET', 'agents', 'macos/1.4.0/WorkBeat.pkg', exp);
  assert.equal(morning, evening);
  const u = new URL(morning);
  assert.equal(u.host, 'acc.r2.cloudflarestorage.com');
  assert.equal(u.pathname, '/b/agents/macos/1.4.0/WorkBeat.pkg');
  assert.equal(u.searchParams.get('X-Amz-Date'), '20261202T000000Z');
  assert.equal(u.searchParams.get('X-Amz-Expires'), String(2 * 86400));
  assert.throws(() => s.sign('http://h', 'PUT', 'agents', 'macos/1.4.0/WorkBeat.pkg', exp));
  assert.throws(() => s.sign('http://h', 'GET', 'agents', '../x.pkg', exp));
});

test('the Mac update link is signed now and lasts only the seconds given (B42)', (t) => {
  const s = new Storage({ endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b' });
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 2, 9, 30) });
  const u = new URL(s.signPackage('macos/1.4.0/WorkBeat.pkg', 300));
  assert.equal(u.pathname, '/b/agents/macos/1.4.0/WorkBeat.pkg');
  assert.equal(u.searchParams.get('X-Amz-Date'), '20261202T093000Z');
  assert.equal(u.searchParams.get('X-Amz-Expires'), '300');
  assert.throws(() => s.signPackage('../x.pkg', 300));
});

test('digest reads an uploaded package once for its size and SHA-256, null when absent (B40)', async (t) => {
  const s = new Storage({ endpoint: 'https://acc.r2.cloudflarestorage.com', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b' });
  const bytes = Buffer.from('a WorkBeat package');
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    asked.push(new URL(url).pathname);
    return url.includes('/1.4.0/') ? new Response(bytes) : new Response(null, { status: 404 });
  });
  const d = await s.digest('agents', 'macos/1.4.0/WorkBeat.pkg');
  assert.deepEqual(d, { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  assert.equal(await s.digest('agents', 'macos/1.5.0/WorkBeat.pkg'), null);
  assert.deepEqual(asked, ['/b/agents/macos/1.4.0/WorkBeat.pkg', '/b/agents/macos/1.5.0/WorkBeat.pkg']);
});
