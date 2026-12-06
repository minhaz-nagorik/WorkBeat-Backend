// Windows half of upload-agent: the version WorkBeat Setup carries, and the website's Setup kit zip.
// Plain Node on any OS, as the Windows agent's own checks read the same values (SetupPackageVerifier).
import { closeSync, createReadStream, openSync, readSync, writeSync } from 'node:fs';

export const WINDOWS_KIT_KEY = 'setup/WorkBeat-Setup-windows.zip'; // SETUP_KITS in install.controller.ts
export const WINDOWS_KIT_ENTRY = 'WorkBeatSetup.exe';
export const WINDOWS_UNINSTALLER = 'WorkBeatUninstaller.exe'; // shipped beside Setup in the kit

const PRODUCT_VERSION = Buffer.from('ProductVersion\0', 'utf16le');

/**
 * The `ProductVersion` in an exe's version resource, without a `+sha` or `-tag` suffix: what build.ps1's `-Version` set, and
 * what the agent compares before it installs an update. Reads only the PE headers and the `.rsrc` section. Null when absent.
 */
export function setupVersion(path: string): string | null {
  const fd = openSync(path, 'r');
  try {
    const read = (at: number, length: number) => {
      const b = Buffer.alloc(length);
      return b.subarray(0, readSync(fd, b, 0, length, at));
    };
    const dos = read(0, 64);
    if (dos.length < 64 || dos.toString('latin1', 0, 2) !== 'MZ') return null;
    const pe = dos.readUInt32LE(0x3c);
    const coff = read(pe, 24);
    if (coff.length < 24 || coff.readUInt32LE(0) !== 0x4550) return null; // "PE\0\0"
    const count = coff.readUInt16LE(6), optional = coff.readUInt16LE(20);
    const table = read(pe + 24 + optional, count * 40);
    for (let i = 0; i + 40 <= table.length; i += 40) {
      if (table.toString('latin1', i, i + 8).replace(/\0+$/, '') !== '.rsrc') continue;
      const va = table.readUInt32LE(i + 12), size = table.readUInt32LE(i + 16), start = table.readUInt32LE(i + 20);
      const blob = versionResource(read(start, size), va);
      return blob ? versionIn(blob) : null;
    }
    return null;
  } finally {
    closeSync(fd);
  }
}

/**
 * The VS_VERSIONINFO the resource directory names (type 16, its first name and language), as Windows reads it. A plain search
 * of the section is not enough: a .NET single-file Setup still carries the runtime host's old version bytes before its own.
 */
export function versionResource(rsrc: Buffer, va: number): Buffer | null {
  const entries = (dir: number) => {
    if (dir + 16 > rsrc.length) return [];
    const n = rsrc.readUInt16LE(dir + 12) + rsrc.readUInt16LE(dir + 14);
    return Array.from({ length: n }, (_, k) => dir + 16 + k * 8).filter((e) => e + 8 <= rsrc.length)
      .map((e) => ({ id: rsrc.readUInt32LE(e), to: rsrc.readUInt32LE(e + 4) }));
  };
  let node = entries(0).find((e) => e.id === 16)?.to; // RT_VERSION
  for (let depth = 0; node !== undefined && node & 0x80000000 && depth < 2; depth++) node = entries(node & 0x7fffffff)[0]?.to;
  if (node === undefined || node & 0x80000000 || node + 8 > rsrc.length) return null;
  const at = rsrc.readUInt32LE(node) - va, size = rsrc.readUInt32LE(node + 4);
  return at >= 0 && at + size <= rsrc.length ? rsrc.subarray(at, at + size) : null;
}

/** The value after the first `ProductVersion` key: a UTF-16 string, DWORD-aligned in the file. */
export function versionIn(rsrc: Buffer, fileOffset = 0): string | null {
  const key = rsrc.indexOf(PRODUCT_VERSION);
  if (key < 0) return null;
  let at = key + PRODUCT_VERSION.length;
  at += (4 - ((fileOffset + at) % 4)) % 4;
  const end = rsrc.indexOf(Buffer.from([0, 0]), at);
  for (let e = end; e >= 0; e = rsrc.indexOf(Buffer.from([0, 0]), e + 1)) {
    if ((e - at) % 2 === 0) return rsrc.toString('utf16le', at, e).split(/[+-]/)[0].trim() || null;
  }
  return null;
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

async function crc32(path: string): Promise<{ crc: number; size: number }> {
  let crc = -1, size = 0;
  for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
    size += chunk.length;
    for (let i = 0; i < chunk.length; i++) crc = CRC[(crc ^ chunk[i]) & 0xff] ^ (crc >>> 8);
  }
  return { crc: (crc ^ -1) >>> 0, size };
}

/** Writes `zip`, holding each file under its name, stored (the MSIs inside barely compress). Under 4 GB in all. */
export async function zipSetup(files: { path: string; name: string }[], zip: string, date = new Date()): Promise<void> {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const fd = openSync(zip, 'w');
  try {
    const centrals: Buffer[] = [];
    let offset = 0;
    for (const f of files) {
      const { crc, size } = await crc32(f.path);
      const name = Buffer.from(f.name, 'latin1');
      if (offset + 30 + name.length + size >= 0xffffffff) throw new Error('the Windows kit is too large for a zip without Zip64');
      const common = (b: Buffer, at: number) => { // version needed, flags, method, time, date, crc, sizes, name length
        b.writeUInt16LE(20, at); b.writeUInt16LE(0, at + 2); b.writeUInt16LE(0, at + 4); b.writeUInt16LE(time, at + 6);
        b.writeUInt16LE(day, at + 8); b.writeUInt32LE(crc, at + 10); b.writeUInt32LE(size, at + 14); b.writeUInt32LE(size, at + 18);
        b.writeUInt16LE(name.length, at + 22);
      };
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0); common(local, 4);
      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); common(central, 6); central.writeUInt32LE(offset, 42);
      centrals.push(central, name);
      writeSync(fd, local); writeSync(fd, name);
      for await (const chunk of createReadStream(f.path) as AsyncIterable<Buffer>) writeSync(fd, chunk);
      offset += local.length + name.length + size;
    }
    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    writeSync(fd, directory); writeSync(fd, end);
  } finally {
    closeSync(fd);
  }
}
