// upload-agent's Windows half: the Setup's own version, and the website's Setup kit zip.
// Usage: node --test dist/windows-setup.test.js
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import * as zlib from 'node:zlib';
import { setupVersion, versionIn, versionResource, WINDOWS_KIT_ENTRY, WINDOWS_UNINSTALLER, zipSetup } from './scripts/windows-setup';

// A version resource String: the key, padding to a DWORD in the file, then the value.
const entry = (value: string, offset: number) => {
  const key = Buffer.from('ProductVersion\0', 'utf16le');
  const pad = Buffer.alloc((4 - ((offset + key.length) % 4)) % 4);
  return Buffer.concat([key, pad, Buffer.from(`${value}\0`, 'utf16le'), Buffer.alloc(4)]);
};

test('the ProductVersion is read without its +sha suffix, at either alignment', () => {
  assert.equal(versionIn(entry('1.0.34+f61d2763ac', 0)), '1.0.34');
  assert.equal(versionIn(Buffer.concat([Buffer.alloc(2), entry('2.1.0', 2)])), '2.1.0');
  assert.equal(versionIn(entry('1.0.34-beta', 0)), '1.0.34');
});

test('the version resource the directory names wins over leftover version bytes earlier in the section', () => {
  const va = 0x5000, decoy = entry('10,0,1526,53008', 96), real = entry('1.0.34+abc', 0);
  const rsrc = Buffer.alloc(96 + decoy.length + real.length);
  const dir = (at: number, id: number, to: number) => { rsrc.writeUInt16LE(1, at + 14); rsrc.writeUInt32LE(id, at + 16); rsrc.writeUInt32LE(to >>> 0, at + 20); };
  dir(0, 16, 0x80000000 | 24); // RT_VERSION
  dir(24, 1, 0x80000000 | 48); // name 1
  dir(48, 0x409, 72); // language: the data entry
  const realAt = 96 + decoy.length;
  rsrc.writeUInt32LE(va + realAt, 72); rsrc.writeUInt32LE(real.length, 76);
  decoy.copy(rsrc, 96); real.copy(rsrc, realAt);

  assert.equal(versionIn(rsrc), '10,0,1526,53008'); // what a plain search finds first
  assert.equal(versionIn(versionResource(rsrc, va)!), '1.0.34');
  assert.equal(versionResource(Buffer.alloc(16), va), null); // no RT_VERSION
});

test('no ProductVersion, or a file that is not a PE, gives null', () => {
  assert.equal(versionIn(Buffer.from('FileVersion\0', 'utf16le')), null);
  const dir = mkdtempSync(join(tmpdir(), 'wb-setup-'));
  try {
    writeFileSync(join(dir, 'not.exe'), 'hello');
    assert.equal(setupVersion(join(dir, 'not.exe')), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a real Windows exe yields its own version', { skip: process.platform !== 'win32' }, () => {
  assert.equal(setupVersion(process.execPath), process.versions.node);
});

test('the kit is a stored zip holding Setup and the Uninstaller, byte for byte', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wb-zip-'));
  try {
    const setup = Buffer.from(Array.from({ length: 70_000 }, (_, i) => (i * 31) % 251));
    const uninstaller = Buffer.from(Array.from({ length: 5_003 }, (_, i) => (i * 7) % 253));
    writeFileSync(join(dir, 'a.exe'), setup);
    writeFileSync(join(dir, 'b.exe'), uninstaller);
    await zipSetup([{ path: join(dir, 'a.exe'), name: WINDOWS_KIT_ENTRY }, { path: join(dir, 'b.exe'), name: WINDOWS_UNINSTALLER }],
      join(dir, 'kit.zip'), new Date(2026, 11, 6, 15, 30, 10));
    const zip = readFileSync(join(dir, 'kit.zip'));

    const end = zip.length - 22;
    assert.equal(zip.readUInt32LE(end), 0x06054b50);
    assert.equal(zip.readUInt16LE(end + 10), 2);
    let at = zip.readUInt32LE(end + 16); // the central directory is where the end says
    assert.equal(at + zip.readUInt32LE(end + 12), end);
    for (const [name, data] of [[WINDOWS_KIT_ENTRY, setup], [WINDOWS_UNINSTALLER, uninstaller]] as const) {
      assert.equal(zip.readUInt32LE(at), 0x02014b50);
      const nameLength = zip.readUInt16LE(at + 28);
      assert.equal(zip.toString('latin1', at + 46, at + 46 + nameLength), name);
      const local = zip.readUInt32LE(at + 42);
      assert.equal(zip.readUInt32LE(local), 0x04034b50);
      assert.equal(zip.readUInt16LE(local + 8), 0); // stored
      const crc = (zlib as any).crc32 ? (zlib as any).crc32(data) >>> 0 : zip.readUInt32LE(local + 14);
      assert.equal(zip.readUInt32LE(local + 14), crc);
      assert.equal(zip.readUInt32LE(local + 18), data.length);
      const body = local + 30 + zip.readUInt16LE(local + 26);
      assert.deepEqual(zip.subarray(body, body + data.length), data);
      at += 46 + nameLength;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
