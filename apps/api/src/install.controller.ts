// /health, the Downloader's /license/validate, and the agent's enroll. No deactivate route (B35); the uninstaller uses POST /v1/agents/uninstall (B36).
import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { enrollBody, licenseValidateBody, LIMITS, normaliseLicenceKey } from './contract';
import { ApiError, Db, fromDbError, parse, sha256, token } from './core';
import { billingError, newestRelease } from './device';
import { tamperAlert } from './mail';
import { setupKitPath, Storage } from './storage';
import { baseUrl, tag } from './http';

const SETUP_PLATFORMS = new Map<string, 'macos' | 'windows'>([['mac', 'macos'], ['windows', 'windows']]);

@Controller()
export class InstallController {
  constructor(@Inject(Db) private db: Db, @Inject(Storage) private storage: Storage) {}

  @Get('health')
  async health() {
    try {
      await this.db.pool.query('SELECT 1');
      return { data: { status: 'ok' } };
    } catch {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Database unreachable');
    }
  }

  // public-setup-kits: the website's download buttons. The kits sit in the private screenshots bucket under
  // setup/, so a 10-minute presigned redirect hands out one key and the bucket stays closed. Only the newest
  // published release's kit (serve-published-setup-kits): an uploaded, unpublished build never reaches the website.
  @Get('v1/setup/:os')
  async setupKit(@Param('os') os: string, @Req() req: FastifyRequest, @Res() res: FastifyReply) {
    const platform = SETUP_PLATFORMS.get(os);
    if (!platform) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    res.header('Access-Control-Allow-Origin', '*'); // lets the website read a 403 and show its snackbar
    // shortcut: exact IPs only, no CIDR ranges; add range matching if the office gets a block of addresses.
    const allowed = (process.env.SETUP_KIT_ALLOWED_IPS ?? '').split(',').map((ip) => ip.trim()).filter(Boolean);
    if (!allowed.includes(req.ip.replace(/^::ffff:/, ''))) throw new ApiError(403, 'FORBIDDEN', 'This IP is not recognised');
    const rel = await this.db.tx((c) => newestRelease(c, platform)); // agent_releases has no tenant data and no RLS
    if (!rel) throw new ApiError(404, 'NOT_FOUND', 'No published release');
    const path = setupKitPath(platform, rel.version);
    // Publishing needs the kit, but a release published before that rule may have none: a clean 404, never R2's error page.
    if (await this.storage.size('screenshots', path) === null) throw new ApiError(404, 'NOT_FOUND', 'No setup kit for the published version');
    const exp = Math.floor(Date.now() / 1000) + 600; // R2 checks expiry at request start, so a slow 250 MB download still finishes
    return res.header('Cache-Control', 'no-store').redirect(this.storage.sign(baseUrl(req), 'GET', 'screenshots', path, exp), 302);
  }

  // enroll-devices/license-validation. Step 1: company + employees. Step 2 (employee_id): + token.
  @Post('v1/license/validate')
  @HttpCode(200)
  async validate(@Req() req: FastifyRequest, @Headers('x-license-key') key: string | undefined, @Body() raw: unknown) {
    return this.db.tx(async (c) => {
      const lic = key ? (await c.query('SELECT * FROM auth_license($1)', [sha256(normaliseLicenceKey(key))])).rows[0] : null;
      if (!lic) throw new ApiError(404, 'LICENSE_NOT_FOUND', 'Licence key not found');
      await c.tenant(lic.company_id);
      tag(req, { company_id: lic.company_id });
      const billing = await billingError(c, lic.company_id, 'install');
      if (billing) throw billing;
      const body = parse(licenseValidateBody, raw ?? {}, 400);

      const { rows: [seat] } = await c.query(
        `SELECT l.seat_limit, c.name,
                (SELECT count(*)::int FROM devices d WHERE d.company_id = c.id AND d.deactivated_at IS NULL AND d.released_at IS NULL) AS used
           FROM licenses l JOIN companies c ON c.id = l.company_id WHERE l.id = $1`,
        [lic.license_id],
      );
      if (seat.seat_limit !== null && seat.used >= seat.seat_limit) throw new ApiError(403, 'SEAT_LIMIT_EXCEEDED', 'No free seat');

      const { rows: employees } = await c.query(
        // the agents' picker keeps one string (several-departments): the departments joined, or null
        "SELECT id, name, email, nullif(array_to_string(departments, ', '), '') AS department FROM employees WHERE company_id = app_company_id() ORDER BY name, id",
      );
      const data: Record<string, unknown> = { company_name: seat.name, employees };
      if (!body.employee_id) return { data };

      if (!employees.some((e) => e.id === body.employee_id)) throw new ApiError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
      const t = token('wbe_');
      const { rows: [row] } = await c.query(
        `INSERT INTO enrollment_tokens (company_id, license_id, token_hash, employee_id, expires_at)
         VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5)) RETURNING expires_at`,
        [lic.company_id, lic.license_id, sha256(t), body.employee_id, LIMITS.enrollmentTokenHours],
      );
      let pkg = null;
      if (body.os) pkg = await newestRelease(c, body.os); // arch is still accepted, never used (B41)
      const exp = Math.floor(Date.now() / 1000) + LIMITS.packageUrlSeconds;
      return {
        data: {
          ...data,
          enrollment_token: t,
          expires_at: row.expires_at,
          package_url: pkg ? this.storage.sign(baseUrl(req), 'GET', 'agents', pkg.storage_path, exp) : null,
          package_sha256: pkg?.sha256 ?? null,
        },
      };
    });
  }

  // enroll-devices/device-enrollment. Order: token, standing, employee, binding, seat.
  @Post('v1/devices/enroll')
  async enroll(@Req() req: FastifyRequest, @Headers('authorization') auth: string | undefined, @Body() raw: unknown, @Res({ passthrough: true }) res: FastifyReply) {
    const presented = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    let mail = () => {};
    try {
      const out = await this.db.tx(async (c) => {
        const tok = presented ? (await c.query('SELECT * FROM auth_enrollment_token($1)', [sha256(presented)])).rows[0] : null;
        if (!tok) throw new ApiError(404, 'ENROLLMENT_TOKEN_INVALID', 'Enrollment token not found');
        if (tok.used) throw new ApiError(403, 'ENROLLMENT_TOKEN_EXHAUSTED', 'Enrollment token already used');
        if (tok.expired) throw new ApiError(403, 'ENROLLMENT_TOKEN_EXPIRED', 'Enrollment token expired');
        const body = parse(enrollBody, raw, 400);
        if (body.employee_id && body.employee_id !== tok.employee_id)
          throw new ApiError(422, 'VALIDATION_FAILED', 'employee_id does not match the token', { fields: ['employee_id'] });

        await c.tenant(tok.company_id);
        tag(req, { company_id: tok.company_id });
        const billing = await billingError(c, tok.company_id, 'install');
        if (billing) throw billing;
        const emp = await c.query('SELECT 1 FROM employees WHERE id = $1', [tok.employee_id]);
        if (!emp.rowCount) throw new ApiError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');

        // Claim the token; a concurrent use of it waits here and then finds it used.
        const claimed = await c.query('UPDATE enrollment_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL', [tok.token_id]);
        if (!claimed.rowCount) throw new ApiError(403, 'ENROLLMENT_TOKEN_EXHAUSTED', 'Enrollment token already used');
        res.status(201); // both outcomes answer 201

        // Serialise enrollments of one device ID in one company, so racing installs share one row.
        await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${tok.company_id}/${body.hardware_id}`]);
        const { rows: [live] } = await c.query(
          'SELECT id, employee_id, last_heartbeat_at FROM devices WHERE company_id = $2 AND hardware_id = $1 AND released_at IS NULL',
          [body.hardware_id, tok.company_id],
        );
        const key = token('wbd_');
        const ident = [body.hostname, body.os, body.os_version, body.arch, body.model ?? null, body.serial_number ?? null, body.agent_version];

        if (live && live.employee_id !== tok.employee_id)
          throw new ApiError(409, 'DEVICE_ASSIGNED', 'Device is bound to another employee; release it first');

        if (live) {
          const dupMs = LIMITS.duplicateHeartbeatMinutes * 60_000;
          if (live.last_heartbeat_at && Date.now() - live.last_heartbeat_at.getTime() < dupMs) {
            const { rows: [t] } = await c.query(
              `INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, detail, occurred_at)
               SELECT gen_random_uuid(), company_id, id, hostname, 'duplicate_device_id', '{}', now() FROM devices WHERE id = $1 RETURNING id`,
              [live.id],
            );
            if (t) mail = await tamperAlert(c, t.id);
          }
          await c.query(
            `UPDATE devices SET key_hash = $2, key_issued_at = now(), deactivated_at = NULL, enrollment_token_id = $3,
                    hostname = $4, os = $5, os_version = $6, arch = $7, model = $8, serial_number = $9, agent_version = $10
              WHERE id = $1`,
            [live.id, sha256(key), tok.token_id, ...ident],
          );
          tag(req, { device_id: live.id });
          return { data: { device_id: live.id, device_key: key, outcome: 'same_binding', notice_required: false } };
        }

        const { rows: [dev] } = await c.query(
          `INSERT INTO devices (company_id, employee_id, enrollment_token_id, key_hash, key_issued_at, hostname, os, os_version,
                                arch, model, serial_number, agent_version, hardware_id, enrolled_via)
           VALUES ($1, $2, $3, $4, now(), $5, $6, $7, $8, $9, $10, $11, $12, 'manual') RETURNING id`,
          [tok.company_id, tok.employee_id, tok.token_id, sha256(key), ...ident, body.hardware_id],
        );
        tag(req, { device_id: dev.id });
        return { data: { device_id: dev.id, device_key: key, outcome: 'new_binding', notice_required: true } };
      });
      mail(); // after commit
      return out;
    } catch (e) {
      throw fromDbError(e) ?? e;
    }
  }
}
