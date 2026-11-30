// Company monitoring pauses (company-pauses, B38): one pause for every device of the company. The agents
// get it beside the employee's own pauses (PAUSES_OF in device.ts); nothing in them changes.
// Same rules as an employee's pause (D31): every pause has an end, it is extended or cancelled, never deleted.
import { Body, Controller, Get, Inject, Param, Patch, Post, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { idOrNone, portalUser } from '../auth';
import { ApiError, Db, parse, Tx } from '../core';

const REASONS = ['public_holiday', 'company_event', 'office_closure', 'other'] as const;
export const COMPANY_PAUSE = `id, starts_at, ends_at, reason, note, created_by, (SELECT name FROM users u WHERE u.id = created_by) AS created_by_name, cancelled_at,
  CASE WHEN cancelled_at IS NOT NULL THEN 'cancelled' WHEN ends_at <= now() THEN 'ended'
       WHEN starts_at <= now() THEN 'active' ELSE 'scheduled' END AS status`;
const optText = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

@Controller('v1/company/pauses')
export class CompanyPausesController {
  constructor(@Inject(Db) private db: Db) {}

  @Get()
  async list(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'employees.view');
      return { data: (await c.query(`SELECT ${COMPANY_PAUSE} FROM company_pauses ORDER BY starts_at DESC`)).rows };
    });
  }

  @Post()
  async create(@Req() req: FastifyRequest, @Body() raw: unknown, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'employees.edit');
      const b = parse(z.object({
        starts_at: z.string().datetime({ offset: true }).optional(),
        ends_at: z.string().datetime({ offset: true }),
        reason: z.enum(REASONS),
        note: optText(500),
      }), raw);
      const now = Date.now();
      const start = b.starts_at ? new Date(b.starts_at) : new Date(now);
      if (start.getTime() < now - 60_000) throw new ApiError(422, 'VALIDATION_FAILED', 'starts_at is in the past', { fields: ['starts_at'] });
      if (new Date(b.ends_at) <= start) throw new ApiError(422, 'VALIDATION_FAILED', 'ends_at must be after starts_at', { fields: ['ends_at'] });
      // None or a moment ago: the database's now(), the clock every status and heartbeat compares to.
      const { rows: [p] } = await c.query( // overlap → exclusion constraint → 409
        `INSERT INTO company_pauses (company_id, starts_at, ends_at, reason, note, created_by)
         VALUES ($1, coalesce($2::timestamptz, now()), $3, $4, $5, $6) RETURNING ${COMPANY_PAUSE}`,
        [u.company_id, start.getTime() <= now ? null : start, b.ends_at, b.reason, b.note, u.id],
      );
      res.status(201);
      return { data: p };
    });
  }

  @Patch(':pause_id')
  async patch(@Req() req: FastifyRequest, @Param('pause_id') pauseId: string, @Body() raw: unknown) {
    return this.db.tx(async (c) => {
      const { p } = await this.pauseFor(c, req, pauseId);
      const b = parse(z.object({ ends_at: z.string().datetime({ offset: true }) }), raw);
      const end = new Date(b.ends_at);
      if (end <= p.starts_at || end.getTime() <= Date.now()) throw new ApiError(422, 'VALIDATION_FAILED', 'ends_at must be after starts_at and now', { fields: ['ends_at'] });
      const { rows: [r] } = await c.query(`UPDATE company_pauses SET ends_at = $2 WHERE id = $1 RETURNING ${COMPANY_PAUSE}`, [p.id, end]);
      return { data: r };
    });
  }

  @Post(':pause_id/cancel')
  async cancel(@Req() req: FastifyRequest, @Param('pause_id') pauseId: string, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const { p, u } = await this.pauseFor(c, req, pauseId);
      const { rows: [r] } = await c.query(`UPDATE company_pauses SET cancelled_at = now(), cancelled_by = $2 WHERE id = $1 RETURNING ${COMPANY_PAUSE}`, [p.id, u.id]);
      res.status(200);
      return { data: r };
    });
  }

  private async pauseFor(c: Tx, req: FastifyRequest, pauseId: string) {
    const u = await portalUser(c, req, 'employees.edit');
    const { rows: [p] } = await c.query('SELECT id, starts_at, ends_at, cancelled_at FROM company_pauses WHERE id = $1 FOR UPDATE', [idOrNone(pauseId)]);
    if (!p) throw new ApiError(404, 'NOT_FOUND', 'Pause not found');
    if (p.cancelled_at || p.ends_at <= new Date()) throw new ApiError(409, 'CONFLICT', 'Pause is cancelled or ended');
    return { u, p };
  }
}
