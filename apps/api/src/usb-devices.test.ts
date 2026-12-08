// control-usb-devices: the pure parts (bodies, query filters, approval summary). The SQL rules are in
// db/tests/0030_control_usb_devices_test.sql and the routes in scripts/smoke.ts.
import assert from 'node:assert/strict';
import { raisePhoneFileAccess } from './usb-alerts';
import { test } from 'node:test';
import { removableStorageSummary } from './changes';
import { usbConnectionBody, usbRunBody } from './contract';
import { usbFilters, usbPage } from './portal/devices.controller';
import { storageBody } from './portal/policy.controller';

const conn = {
  id: '0193a1b2-0000-4000-8000-000000000001', run_id: '0193a1b0-0000-4000-8000-000000000001', bus: 'usb', kind: 'storage',
  vendor_id: 1921, product_id: 21889, name: 'Ultra Fit', manufacturer: 'SanDisk', serial: '4C530001230101117392',
  connected_at: 1765180800000, connected_exact: true, removed_at: null, blocked: true,
};
const user = { team_only: false, id: '00000000-0000-4000-8000-0000000000aa' };

test('usb-connections: the contract example is accepted, times become dates', () => {
  const b = usbConnectionBody.parse(conn);
  assert.deepEqual(b.connected_at, new Date(1765180800000));
  assert.equal(b.removed_at, null);
});

test('usb-connections: a device off USB without ids, maker or serial is accepted', () => {
  assert.ok(usbConnectionBody.safeParse({ ...conn, bus: 'other', vendor_id: null, product_id: null, manufacturer: null, serial: null, name: '' }).success);
});

test('usb-connections: a bad body is refused (agents drop it on 422)', () => {
  for (const bad of [{ kind: 'printer' }, { bus: 'thunderbolt' }, { vendor_id: 65536 }, { product_id: -1 }, { name: 'x'.repeat(256) },
    { id: 'nope' }, { connected_exact: undefined }, { blocked: 'yes' }, { removed_at: 'yesterday' }])
    assert.equal(usbConnectionBody.safeParse({ ...conn, ...bad }).success, false, JSON.stringify(bad));
});

test('usb-runs: id and started_at are required', () => {
  assert.ok(usbRunBody.safeParse({ id: conn.run_id, started_at: 1765180790000 }).success);
  assert.equal(usbRunBody.safeParse({ id: conn.run_id }).success, false);
});

test('usb history: kind is repeatable or comma separated; empty filters are null', () => {
  const f = usbFilters(user, { kind: ['storage', 'phone,input'] });
  assert.deepEqual(f[2], ['storage', 'phone', 'input']);
  assert.deepEqual(f.slice(3), [null, null, null, null, null, null, null, null, null]);
});

test('usb history: a malformed computer or employee id matches nothing instead of failing', () => {
  const f = usbFilters(user, { device_id: 'x', employee_id: 'y' });
  assert.equal(f[4], '00000000-0000-0000-0000-000000000000');
  assert.equal(f[7], '00000000-0000-0000-0000-000000000000');
});

test('usb history: search escapes LIKE wildcards', () => {
  assert.equal(usbFilters(user, { q: '50%_off' })[8], '%50\\%\\_off%');
});

test('usb history: a bad state, date or cursor is 422', () => {
  for (const q of [{ state: 'gone' }, { from: 'monday' }, { cursor: 'abc' }])
    assert.throws(() => usbFilters(user, q), (e: any) => e.status === 422 && e.code === 'VALIDATION_FAILED', JSON.stringify(q));
});

test('usb history: the cursor round-trips connected_at and id', () => {
  const at = '2026-12-08T08:00:00.000Z', id = '0193a1b2-0000-4000-8000-000000000001';
  const f = usbFilters(user, { cursor: Buffer.from(`${at}|${id}`).toString('base64url') });
  assert.deepEqual(f.slice(10), [at, id]);
});

test('removable storage: a department listed twice in another case is refused', () => {
  assert.equal(storageBody.safeParse({ departments: [{ department: 'Design', block: true }, { department: ' design ', block: false }] }).success, false);
  assert.ok(storageBody.safeParse({ company: false }).success);
  assert.ok(storageBody.safeParse({}).success);
  assert.equal(storageBody.safeParse({ departments: [{ department: 'Dev' }] }).success, false, 'a department needs one setting');
  assert.deepEqual(storageBody.parse({ departments: [{ department: 'Dev', allow_dev_devices: true }] }).departments,
    [{ department: 'Dev', block: null, allow_dev_devices: true }], 'an old client without allow_dev_devices still works');
});

test('removable storage: the approval summary names what changes', () => {
  assert.equal(removableStorageSummary({ company: false, departments: [{ department: 'Design', block: true }] }),
    'Allow USB storage for the whole company; USB storage by department: Design storage blocked');
  assert.equal(removableStorageSummary({ departments: [{ department: 'Dev', block: null, allow_dev_devices: true }] }),
    'USB storage by department: Dev dev devices allowed');
  assert.equal(removableStorageSummary({ departments: [] }), 'Remove every department setting for USB storage');
  assert.equal(removableStorageSummary({}), 'Change the USB storage settings');
});

test('Page three of ten a page', () => {
  assert.deepEqual(usbPage({ limit: '10', offset: '20' }), { limit: 10, offset: 20 });
  assert.deepEqual(usbPage({}), { limit: 50, offset: 0 });
  for (const bad of [{ limit: '0' }, { limit: '101' }, { offset: '-1' }, { limit: '2.5' }, { offset: 'x' }])
    assert.throws(() => usbPage(bad), /must be a whole number/);
});

test('phone_file_access: only with blocking on, and one open event per device', async () => {
  const run = async (on: boolean, open: boolean) => {
    const sql: string[] = [];
    const c = { query: async (q: string) => {
      sql.push(q);
      if (q.includes('removable_storage_blocked')) return { rows: [{ on }] };
      if (q.startsWith('UPDATE tamper_events')) return { rows: open ? [{ id: 'e1' }] : [] };
      return { rows: [] }; // the insert finds no device row here, so no mail is built
    } };
    await raisePhoneFileAccess(c, 'd1', 'Redmi Note 12', 'Xiaomi', true);
    return sql.some((q) => q.includes('INSERT INTO tamper_events'));
  };
  assert.equal(await run(false, false), false, 'blocking off: no alert');
  assert.equal(await run(true, true), false, 'an open alert only counts up');
  assert.equal(await run(true, false), true, 'blocking on, none open: a new alert');
});
