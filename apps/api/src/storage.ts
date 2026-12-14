// Private object storage with signed URLs, all in Cloudflare R2: screenshots (B26) and, under agents/,
// agent packages (B40). Callers only use sign/size/remove.
import { createHash, createHmac } from 'node:crypto';

export type Bucket = 'screenshots' | 'agents';
const SAFE_PATH = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
// A screenshot's thumbnail sits next to it: {company}/{device}/{id}.thumb.jpg.
export const thumbPath = (path: string) => path.replace(/\.jpg$/, '.thumb.jpg');
// The website's Setup kit of one agent version (screenshots bucket): upload-agent writes it, publishing needs it, and
// GET /v1/setup/{os} serves only the published version's, so the website never hands out an unpublished build.
export const setupKitPath = (platform: 'macos' | 'windows', version: string) =>
  `setup/${platform}/${version}/WorkBeat-Setup-${platform === 'macos' ? 'mac' : 'windows'}.zip`;
const SAFE_NAME = /^[A-Za-z0-9._-]{1,200}$/; // download file names: safe inside a quoted header value
const R2_TIMEOUT_MS = 5_000; // a hung R2 call fails the request instead of waiting forever
const R2_DIGEST_TIMEOUT_MS = 5 * 60_000; // reading a whole package (up to a few hundred MB) at publish

export type R2 = { endpoint: string; accessKeyId: string; secretAccessKey: string; bucket: string };

const hmac = (k: Buffer | string, v: string) => createHmac('sha256', k).update(v).digest();
const enc = (v: string) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// AWS SigV4 query-string presigning (what R2's S3 API accepts). `path` is the raw URI path.
export function presign(o: {
  method: string; host: string; path: string; region: string; accessKeyId: string; secretAccessKey: string;
  date: Date; expires: number; headers?: Record<string, string>; query?: Record<string, string>;
}) {
  const amzDate = o.date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const scope = `${amzDate.slice(0, 8)}/${o.region}/s3/aws4_request`;
  const headers: Record<string, string> = { ...o.headers, host: o.host };
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const query = Object.entries({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${o.accessKeyId}/${scope}`, 'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(o.expires), 'X-Amz-SignedHeaders': names.join(';'), ...o.query,
  }).map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&');
  const uri = o.path.split('/').map(enc).join('/');
  const creq = [o.method, uri, query, names.map((h) => `${h}:${lower[h]}\n`).join(''), names.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const sts = ['AWS4-HMAC-SHA256', amzDate, scope, createHash('sha256').update(creq).digest('hex')].join('\n');
  const kSign = [amzDate.slice(0, 8), o.region, 's3', 'aws4_request'].reduce<Buffer>((k, v) => hmac(k, v), Buffer.from('AWS4' + o.secretAccessKey));
  return `https://${o.host}${uri}?${query}&X-Amz-Signature=${hmac(kSign, sts).toString('hex')}`;
}

export class Storage {
  constructor(private r2: R2) {}

  // exp: Unix seconds. download (screenshots only): a GET R2 answers as an attachment with that file name.
  // Agent packages sit under agents/ (B40); a GET of one is signed at the start of the UTC day, so the policy's
  // update URL is the same all day on every instance and its ETag moves only daily (B16).
  sign(_base: string, method: 'GET' | 'PUT', bucket: Bucket, path: string, exp: number, download?: string) {
    if (download !== undefined && (method !== 'GET' || bucket !== 'screenshots' || !SAFE_NAME.test(download))) throw new Error('bad download name');
    const now = Math.floor(Date.now() / 1000);
    if (bucket === 'agents') {
      if (method !== 'GET') throw new Error('developers upload agent packages to R2 directly'); // B40
      const day = now - (now % 86400);
      return this.r2Url('GET', bucket, path, Math.max(1, exp - day), undefined, undefined, new Date(day * 1000));
    }
    // PUT signs Content-Type, so R2 refuses anything but a JPEG.
    return this.r2Url(method, bucket, path, Math.max(1, exp - now), method === 'PUT' ? { 'content-type': 'image/jpeg' } : undefined,
      download ? { 'response-content-disposition': `attachment; filename="${download}"`, 'response-content-type': 'image/jpeg' } : undefined);
  }

  // The Mac agent's update link (B42): signed now and short-lived, handed out only when the agent asks for it.
  signPackage(path: string, seconds: number) {
    return this.r2Url('GET', 'agents', path, seconds);
  }

  private r2Url(method: string, bucket: Bucket, path: string, expires: number, headers?: Record<string, string>,
    query?: Record<string, string>, date = new Date()) {
    if (!SAFE_PATH.test(path) || path.split('/').some((p) => p === '..' || p === '.')) throw new Error('bad storage path');
    const r2 = this.r2;
    const key = bucket === 'agents' ? `agents/${path}` : path;
    return presign({ method, host: new URL(r2.endpoint).host, path: `/${r2.bucket}/${key}`, region: 'auto',
      accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey, date, expires, headers, query });
  }

  async size(bucket: Bucket, path: string): Promise<number | null> {
    const r = await fetch(this.r2Url('HEAD', bucket, path, 60), { method: 'HEAD', signal: AbortSignal.timeout(R2_TIMEOUT_MS) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`R2 HEAD ${r.status}`);
    return Number(r.headers.get('content-length'));
  }

  // Size and SHA-256 of a package a developer uploaded (B40), read by streaming it once; null when absent.
  async digest(bucket: 'agents', path: string): Promise<{ size: number; sha256: string } | null> {
    const r = await fetch(this.r2Url('GET', bucket, path, 600), { signal: AbortSignal.timeout(R2_DIGEST_TIMEOUT_MS) });
    if (r.status === 404) return null;
    if (!r.ok || !r.body) throw new Error(`R2 GET ${r.status}`);
    const hash = createHash('sha256');
    let size = 0;
    for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) { hash.update(chunk); size += chunk.length; }
    return { size, sha256: hash.digest('hex') };
  }

  // Every key under agents/ (B50). shortcut: the first 1000 keys only; page with continuation-token past that.
  async agentKeys(): Promise<string[]> {
    const r2 = this.r2;
    const url = presign({ method: 'GET', host: new URL(r2.endpoint).host, path: `/${r2.bucket}`, region: 'auto', accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey, date: new Date(), expires: 60, query: { 'list-type': '2', prefix: 'agents/' } });
    const r = await fetch(url, { signal: AbortSignal.timeout(R2_TIMEOUT_MS) });
    if (!r.ok) throw new Error(`R2 LIST ${r.status}`);
    return [...(await r.text()).matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
  }

  async remove(bucket: Bucket, path: string) {
    const r = await fetch(this.r2Url('DELETE', bucket, path, 60), { method: 'DELETE', signal: AbortSignal.timeout(R2_TIMEOUT_MS) });
    if (!r.ok && r.status !== 404) throw new Error(`R2 DELETE ${r.status}`);
  }
}
