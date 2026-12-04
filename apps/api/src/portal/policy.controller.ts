// Block rules, sensitive domains, productivity rules and the collection notice (serve-agent-policy).
// Triggers in 0001 raise companies.policy_version on every block-rule and sensitive-domain write.
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Put, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ADMIN, idOrNone, NO_COMPANY_ROLE, portalUser } from '../auth';
import { ApiError, Db, parse, Tx } from '../core';
import { checkLines, importLines, refuse } from './csv-import';

const NOTICE_MAX = 10_000;
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
// Chrome URLBlocklist filter: [scheme://][.]host[:port][/path][?query]
const URL_FILTER = /^([a-z][a-z0-9+.-]*:\/\/)?\.?([a-z0-9-]+\.)*[a-z0-9-]+(:\d{1,5})?(\/[^\s?#]*)?(\?[^\s#]*)?$/i;

export const isBareHost = (p: string) => HOST.test(p) && !IPV4.test(p);

// regex input → url rules: ^(https?://)?(www\.)?(a\.com|b\.com)/path(.*)?$ style only (block-rules spec).
export function compileRegex(re: string): string[] | null {
  const m = /^\^?(?:https\?:\/\/)?(?:\(www\\\.\)\?)?(\([^()]+\)|[a-z0-9\\.-]+)((?:\/[^()*+?[\]{}|^$\\]*)?)(?:\.\*)?\$?$/i.exec(re.trim());
  if (!m) return null;
  const hosts = (m[1].startsWith('(') ? m[1].slice(1, -1).split('|') : [m[1]]).map((h) => h.replace(/\\\./g, '.').toLowerCase());
  if (!hosts.every((h) => isBareHost(h) && !/\\/.test(h))) return null;
  return hosts.map((h) => h + (m[2] || ''));
}

function validRule(type: 'domain' | 'url', pattern: string) {
  const ok = type === 'domain' ? isBareHost(pattern) : URL_FILTER.test(pattern) && pattern.length <= 2048;
  if (!ok) throw new ApiError(422, 'VALIDATION_FAILED', `Invalid ${type} pattern`, { fields: ['pattern'] });
}
const RULE = 'id, type, pattern, reason, created_at';
// department NULL = the whole company (department-productivity-rules).
const PRULE = 'id, match_type, pattern, category, department';

// import-policy-lists: each list's CSV lines checked as its single add route checks one (all or nothing).
const CATEGORIES = ['productive', 'neutral', 'unproductive'];
const keys = async (c: Tx, sql: string) => new Set((await c.query(sql)).rows.map((r) => r.k as string));

async function checkProductivity(c: Tx, body: unknown) {
  const taken = await keys(c, `SELECT lower(btrim(coalesce(department, ''))) || '|' || match_type || '|' || lower(pattern) AS k
    FROM productivity_rules WHERE company_id = app_company_id()`);
  return checkLines(importLines(body, 'type'), ([type = '', raw = '', cat = '', dept = '']) => {
    const t = type.toLowerCase(), match = t === 'app' ? 'app' : t === 'website' || t === 'domain' ? 'domain' : null;
    const pattern = match === 'domain' ? raw.toLowerCase() : raw, category = cat.toLowerCase(), reasons: string[] = [];
    if (!match) reasons.push('type_invalid');
    if (!pattern) reasons.push('pattern_required');
    else if (pattern.length > 512 || (match === 'domain' && !isBareHost(pattern))) reasons.push('pattern_invalid');
    if (!CATEGORIES.includes(category)) reasons.push('category_invalid');
    if (dept.length > 200) reasons.push('department_invalid');
    return { row: { match_type: match, pattern, category, department: dept || null }, key: `${dept.toLowerCase()}|${match}|${pattern.toLowerCase()}`, reasons };
  }, taken);
}

async function checkBlock(c: Tx, body: unknown) { // whole websites only, as the single add (A20)
  const taken = await keys(c, "SELECT lower(pattern) AS k FROM block_rules WHERE company_id = app_company_id() AND type = 'domain'");
  return checkLines(importLines(body, 'website'), ([raw = '', reason = '']) => {
    const pattern = raw.toLowerCase(), reasons: string[] = [];
    if (!pattern) reasons.push('pattern_required');
    else if (!isBareHost(pattern)) reasons.push('pattern_invalid');
    if (reason.length > 500) reasons.push('reason_too_long');
    return { row: { type: 'domain', pattern, reason: reason || null }, key: pattern, reasons };
  }, taken);
}

async function checkSensitive(c: Tx, body: unknown) {
  const taken = await keys(c, 'SELECT lower(pattern) AS k FROM sensitive_domains WHERE company_id = app_company_id()');
  const platform = await keys(c, 'SELECT lower(pattern) AS k FROM platform_sensitive_domains');
  return checkLines(importLines(body, 'website'), ([raw = '']) => {
    const pattern = raw.toLowerCase(), reasons: string[] = [];
    if (!pattern) reasons.push('pattern_required');
    else if (!isBareHost(pattern)) reasons.push('pattern_invalid');
    else if (platform.has(pattern)) reasons.push('private_already');
    return { row: { pattern }, key: pattern, reasons };
  }, taken);
}

@Controller('v1')
export class PolicyController {
  constructor(@Inject(Db) private db: Db) {}

  // import-policy-lists: check = read-only, never waits for approval; import = all or nothing, 201 { created }.
  @Post('productivity-rules/import/check')
  @HttpCode(200)
  async checkProductivityImport(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      const { rows, invalid } = await checkProductivity(c, req.body);
      return { data: { rows: rows.length, invalid } };
    });
  }

  @Post('productivity-rules/import')
  async importProductivity(@Req() req: FastifyRequest, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'policy.edit');
      const { rows, invalid } = await checkProductivity(c, req.body);
      refuse(invalid);
      await c.query( // productivity_rules_unique: a concurrent add of the same rule → 409, nothing written
        `INSERT INTO productivity_rules (company_id, match_type, pattern, category, department, created_by)
         SELECT $1, x.match_type, x.pattern, x.category, x.department, $3
           FROM jsonb_to_recordset($2) AS x(match_type text, pattern text, category text, department text)`,
        [u.company_id, JSON.stringify(rows), u.id],
      );
      res.status(201);
      return { data: { created: rows.length } };
    });
  }

  @Post('block-rules/import/check')
  @HttpCode(200)
  async checkBlockImport(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      const { rows, invalid } = await checkBlock(c, req.body);
      return { data: { rows: rows.length, invalid } };
    });
  }

  @Post('block-rules/import')
  async importBlock(@Req() req: FastifyRequest, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'policy.edit');
      const { rows, invalid } = await checkBlock(c, req.body);
      refuse(invalid);
      await c.query( // block_rules_unique → 409
        `INSERT INTO block_rules (company_id, type, pattern, reason, created_by)
         SELECT $1, x.type, x.pattern, x.reason, $3 FROM jsonb_to_recordset($2) AS x(type text, pattern text, reason text)`,
        [u.company_id, JSON.stringify(rows), u.id],
      );
      res.status(201);
      return { data: { created: rows.length } };
    });
  }

  @Post('sensitive-domains/import/check')
  @HttpCode(200)
  async checkSensitiveImport(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      const { rows, invalid } = await checkSensitive(c, req.body);
      return { data: { rows: rows.length, invalid } };
    });
  }

  @Post('sensitive-domains/import')
  async importSensitive(@Req() req: FastifyRequest, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'policy.edit');
      const { rows, invalid } = await checkSensitive(c, req.body);
      refuse(invalid);
      await c.query( // sensitive_domains_unique → 409
        `INSERT INTO sensitive_domains (company_id, pattern, created_by) SELECT $1, x.pattern, $3 FROM jsonb_to_recordset($2) AS x(pattern text)`,
        [u.company_id, JSON.stringify(rows), u.id],
      );
      res.status(201);
      return { data: { created: rows.length } };
    });
  }

  @Get('block-rules')
  async blockRules(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.view');
      return { data: (await c.query(`SELECT r.id, r.type, r.pattern, r.reason, r.created_at, u.name AS created_by_name
        FROM block_rules r LEFT JOIN users u ON u.id = r.created_by WHERE r.company_id = app_company_id() ORDER BY r.created_at, r.id`)).rows };
    });
  }

  @Post('block-rules')
  async addBlockRule(@Req() req: FastifyRequest, @Body() raw: unknown, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'policy.edit');
      const b = parse(z.object({ type: z.enum(['domain', 'url', 'regex']), pattern: z.string().trim().min(1).max(2048), reason: z.string().max(500).nullish() }), raw);
      let rules: { type: 'domain' | 'url'; pattern: string }[];
      if (b.type === 'regex') {
        const urls = compileRegex(b.pattern);
        if (!urls) throw new ApiError(422, 'VALIDATION_FAILED', 'Regex cannot be turned into URL rules', { fields: ['pattern'] });
        rules = urls.map((p) => ({ type: 'url', pattern: p }));
      } else rules = [{ type: b.type, pattern: b.type === 'domain' ? b.pattern.toLowerCase() : b.pattern }];
      rules.forEach((r) => validRule(r.type, r.pattern));
      const out = [];
      for (const r of rules) // block_rules_unique → 409
        out.push((await c.query(`INSERT INTO block_rules (company_id, type, pattern, reason, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING ${RULE}`,
          [u.company_id, r.type, r.pattern, b.reason ?? null, u.id])).rows[0]);
      res.status(201);
      return { data: b.type === 'regex' ? out : out[0] };
    });
  }

  @Patch('block-rules/:id')
  async patchBlockRule(@Req() req: FastifyRequest, @Param('id') id: string, @Body() raw: unknown) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      const b = parse(z.object({ pattern: z.string().trim().min(1).max(2048).optional(), reason: z.string().max(500).nullish() }), raw);
      const { rows: [cur] } = await c.query('SELECT id, type FROM block_rules WHERE id = $1', [idOrNone(id)]);
      if (!cur) throw new ApiError(404, 'NOT_FOUND', 'Rule not found');
      const pattern = b.pattern && cur.type === 'domain' ? b.pattern.toLowerCase() : b.pattern;
      if (pattern) validRule(cur.type, pattern);
      const { rows: [r] } = await c.query(
        `UPDATE block_rules SET pattern = coalesce($2, pattern), reason = CASE WHEN $3 THEN $4 ELSE reason END WHERE id = $1 RETURNING ${RULE}`,
        [cur.id, pattern ?? null, 'reason' in b, b.reason ?? null],
      );
      return { data: r };
    });
  }

  @Delete('block-rules/:id')
  async deleteBlockRule(@Req() req: FastifyRequest, @Param('id') id: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      if (!(await c.query('DELETE FROM block_rules WHERE id = $1', [idOrNone(id)])).rowCount) throw new ApiError(404, 'NOT_FOUND', 'Rule not found');
    });
    res.status(204);
  }

  @Get('sensitive-domains')
  async sensitive(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.view');
      const { rows } = await c.query(
        `SELECT id, pattern, is_default, 'company' AS source, created_at FROM sensitive_domains WHERE company_id = app_company_id()
         UNION ALL SELECT id, pattern, false, 'workbeat', created_at FROM platform_sensitive_domains ORDER BY 2`,
      );
      return { data: rows };
    });
  }

  @Post('sensitive-domains')
  async addSensitive(@Req() req: FastifyRequest, @Body() raw: unknown, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'policy.edit');
      const { pattern } = parse(z.object({ pattern: z.string().trim().toLowerCase().min(1).max(253) }), raw);
      if (!isBareHost(pattern)) throw new ApiError(422, 'VALIDATION_FAILED', 'Must be a bare host name', { fields: ['pattern'] });
      if ((await c.query('SELECT 1 FROM platform_sensitive_domains WHERE lower(pattern) = $1', [pattern])).rowCount)
        throw new ApiError(409, 'CONFLICT', 'WorkBeat already keeps this site private');
      const { rows: [r] } = await c.query(
        'INSERT INTO sensitive_domains (company_id, pattern, created_by) VALUES ($1, $2, $3) RETURNING id, pattern, is_default, \'company\' AS source, created_at',
        [u.company_id, pattern, u.id],
      );
      res.status(201);
      return { data: r };
    });
  }

  @Delete('sensitive-domains/:id')
  async deleteSensitive(@Req() req: FastifyRequest, @Param('id') id: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      if (!(await c.query('DELETE FROM sensitive_domains WHERE id = $1', [idOrNone(id)])).rowCount) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    });
    res.status(204);
  }

  @Get('productivity-rules')
  async productivity(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.view');
      return { data: (await c.query(`SELECT ${PRULE} FROM productivity_rules WHERE company_id = app_company_id() ORDER BY lower(coalesce(department, '')), match_type, lower(pattern)`)).rows };
    });
  }

  @Post('productivity-rules')
  async addProductivity(@Req() req: FastifyRequest, @Body() raw: unknown, @Res({ passthrough: true }) res: FastifyReply) {
    return this.db.tx(async (c) => {
      const u = await portalUser(c, req, 'policy.edit');
      const b = parse(z.object({ match_type: z.enum(['app', 'domain']), pattern: z.string().trim().min(1).max(512), category: z.enum(['productive', 'neutral', 'unproductive']),
        department: z.string().trim().min(1).max(200).nullable().optional() }), raw);
      const pattern = b.match_type === 'domain' ? b.pattern.toLowerCase() : b.pattern;
      if (b.match_type === 'domain' && !isBareHost(pattern)) throw new ApiError(422, 'VALIDATION_FAILED', 'Must be a bare host name', { fields: ['pattern'] });
      const { rows: [r] } = await c.query(
        `INSERT INTO productivity_rules (company_id, match_type, pattern, category, created_by, department) VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${PRULE}`,
        [u.company_id, b.match_type, pattern, b.category, u.id, b.department ?? null],
      );
      res.status(201);
      return { data: r };
    });
  }

  @Patch('productivity-rules/:id')
  async patchProductivity(@Req() req: FastifyRequest, @Param('id') id: string, @Body() raw: unknown) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      // Every field optional, at least one (edit-productivity-rules); the result is checked like POST.
      const b = parse(z.object({ match_type: z.enum(['app', 'domain']).optional(), pattern: z.string().trim().min(1).max(512).optional(),
        category: z.enum(['productive', 'neutral', 'unproductive']).optional(), department: z.string().trim().min(1).max(200).nullable().optional() })
        .refine((o) => Object.keys(o).length > 0, 'Nothing to change'), raw);
      const { rows: [cur] } = await c.query(`SELECT ${PRULE} FROM productivity_rules WHERE id = $1 FOR UPDATE`, [idOrNone(id)]);
      if (!cur) throw new ApiError(404, 'NOT_FOUND', 'Rule not found');
      const match = b.match_type ?? cur.match_type;
      const pattern = match === 'domain' ? (b.pattern ?? cur.pattern).toLowerCase() : (b.pattern ?? cur.pattern);
      if (match === 'domain' && !isBareHost(pattern)) throw new ApiError(422, 'VALIDATION_FAILED', 'Must be a bare host name', { fields: ['pattern'] });
      const { rows: [r] } = await c.query( // a duplicate → 23505 → 409
        `UPDATE productivity_rules SET match_type = $2, pattern = $3, category = $4, department = $5 WHERE id = $1 RETURNING ${PRULE}`,
        [cur.id, match, pattern, b.category ?? cur.category, b.department === undefined ? cur.department : b.department],
      );
      return { data: r };
    });
  }

  @Delete('productivity-rules/:id')
  async deleteProductivity(@Req() req: FastifyRequest, @Param('id') id: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.db.tx(async (c) => {
      await portalUser(c, req, 'policy.edit');
      if (!(await c.query('DELETE FROM productivity_rules WHERE id = $1', [idOrNone(id)])).rowCount) throw new ApiError(404, 'NOT_FOUND', 'Rule not found');
    });
    res.status(204);
  }

  @Get('settings/notice')
  async notice(@Req() req: FastifyRequest) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, ADMIN);
      return { data: (await c.query('SELECT notice_text, notice_version FROM companies')).rows[0] };
    });
  }

  // The notice text is staff-managed: every company role gets 403. A company admin still reads it.
  @Put('settings/notice')
  async putNotice(@Req() req: FastifyRequest, @Body() raw: unknown) {
    return this.db.tx(async (c) => {
      await portalUser(c, req, NO_COMPANY_ROLE);
      const b = parse(z.object({ notice_text: z.string().trim().min(1).max(NOTICE_MAX) }), raw, 422);
      // A changed text raises notice_version; the companies_policy trigger raises policy_version.
      const { rows: [r] } = await c.query(
        `UPDATE companies SET notice_text = $1, notice_version = notice_version + CASE WHEN notice_text = $1 THEN 0 ELSE 1 END
          WHERE id = app_company_id() RETURNING notice_text, notice_version`,
        [b.notice_text],
      );
      return { data: r };
    });
  }
}
