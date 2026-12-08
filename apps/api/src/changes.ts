// Maker-checker (change-approvals; product owner 17 and 19 Nov 2026). A member's write, and a Company
// Admin's write while the company has another Company Admin, runs exactly as it would, so every
// 400/404/409/422 comes back at once, but its transaction is rolled back and the request is stored as
// a pending change. Approving replays the stored request as the approving Company Admin, who is never
// the one who asked (portal/changes.controller.ts).
import { randomBytes } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { ApiError, config, Tx } from './core';
import { sendMail } from './mail';

type Resource = 'employee' | 'employee_import' | 'monitoring_settings' | 'pause' | 'company_pause' | 'device' | 'alert' | 'block_rule' | 'sensitive_domain' | 'productivity_rule'
  | 'removable_storage'
  | 'invitation' | 'user' | 'role' | 'company_settings' | 'deployment'
  | 'company' | 'license' | 'custom_domain' | 'password' | 'agent_release' | 'platform_sensitive_domain' | 'staff_invitation' | 'staff_user';
type Ctx = { c: Tx; params: Record<string, string>; body: any; result: any };
type Spec = { resource: Resource; action: string; target?: (x: Ctx) => string | null; summary: (x: Ctx) => Promise<string> };

const one = async (c: Tx, sql: string, id: string) => (await c.query(sql, [id])).rows[0] ?? {};
const emp = (x: Ctx) => one(x.c, 'SELECT name FROM employees WHERE id = $1', x.params.id).then((r) => r.name ?? 'an employee');
const host = (x: Ctx) => one(x.c, 'SELECT hostname FROM devices WHERE id = $1', x.params.id).then((r) => r.hostname ?? 'a computer');
const rule = (table: string) => (x: Ctx) => one(x.c, `SELECT pattern FROM ${table} WHERE id = $1`, x.params.id).then((r) => r.pattern ?? 'a rule');
const id = (x: Ctx) => x.params.id ?? null;
const person = (x: Ctx) => one(x.c, 'SELECT name FROM users WHERE id = $1', x.params.id).then((r) => r.name ?? 'a user');
const roleName = async (x: Ctx, roleId: string | undefined) =>
  roleId ? (await one(x.c, 'SELECT name FROM roles WHERE id = $1', roleId)).name ?? 'a role' : 'Company Admin';
const invitee = (x: Ctx) => one(x.c, 'SELECT email FROM invitations WHERE id = $1', x.params.id).then((r) => r.email ?? 'someone');
// department-block-rules: " for the Sales, Support departments", or `none` when no department is named.
const forDepts = (ds: unknown, none: string) => (Array.isArray(ds) && ds.length ? ` for the ${ds.join(', ')} department${ds.length > 1 ? 's' : ''}` : none);
const CATEGORY: Record<string, string> = { productive: 'productive', neutral: 'neutral', unproductive: 'unproductive' };

// "Design storage allowed and dev devices allowed"; a null setting is left out.
const deptText = (d: any) => `${d?.department} ${[
  ...(typeof d?.block === 'boolean' ? [`storage ${d.block ? 'blocked' : 'allowed'}`] : []),
  ...(typeof d?.allow_dev_devices === 'boolean' ? [`dev devices ${d.allow_dev_devices ? 'allowed' : 'not allowed'}`] : []),
].join(' and ')}`;
// control-usb-devices: "Block USB storage for the whole company; USB storage by department: Design allowed, Sales blocked".
export function removableStorageSummary(body: any): string {
  const parts = [
    ...(typeof body?.company === 'boolean' ? [`${body.company ? 'Block' : 'Allow'} USB storage for the whole company`] : []),
    ...(Array.isArray(body?.departments)
      ? [body.departments.length ? `USB storage by department: ${body.departments.map(deptText).join(', ')}`
        : 'Remove every department setting for USB storage'] : []),
  ];
  return (parts.join('; ') || 'Change the USB storage settings').slice(0, 300);
}

// Keyed by `${method} ${route}`; only these routes become changes.
const APPROVAL: Record<string, Spec> = {
  'POST /v1/employees': { resource: 'employee', action: 'create', summary: async (x) => `Add employee ${x.body?.name} (${x.body?.email})` },
  'POST /v1/employees/import': { resource: 'employee_import', action: 'import',
    summary: async (x) => `Import ${x.result?.data?.created ?? 0} employees from a CSV file` },
  'PATCH /v1/employees/:id': { resource: 'employee', action: 'update', target: id, summary: async (x) => `Change the details of ${await emp(x)}` },
  'POST /v1/productivity-rules/import': { resource: 'productivity_rule', action: 'import',
    summary: async (x) => `Import ${x.result?.data?.created ?? 0} productivity rules from a CSV file` },
  'POST /v1/block-rules/import': { resource: 'block_rule', action: 'import', summary: async (x) => `Import ${x.result?.data?.created ?? 0} block rules from a CSV file` }, // one per website and department
  'POST /v1/sensitive-domains/import': { resource: 'sensitive_domain', action: 'import',
    summary: async (x) => `Import ${x.result?.data?.created ?? 0} private sites from a CSV file` },
  'POST /v1/employees/delete': { resource: 'employee', action: 'delete', summary: async (x) => {
    const { rows } = await x.c.query('SELECT name FROM employees WHERE id = ANY($1::uuid[]) ORDER BY name', [x.body?.ids ?? []]);
    return `Delete ${rows.length} employee${rows.length === 1 ? '' : 's'} and everything recorded about them: ${rows.map((r) => r.name).join(', ')}`;
  } },
  'PUT /v1/employees/:id/monitoring-settings': { resource: 'monitoring_settings', action: 'update', target: id,
    summary: async (x) => `Change what is monitored for ${await emp(x)}` },
  'POST /v1/employees/:id/pauses': { resource: 'pause', action: 'create', target: id, summary: async (x) => `Pause monitoring of ${await emp(x)}` },
  'PATCH /v1/employees/:id/pauses/:pause_id': { resource: 'pause', action: 'update', target: (x) => x.params.pause_id,
    summary: async (x) => `Change the end of the monitoring pause of ${await emp(x)}` },
  'POST /v1/employees/:id/pauses/:pause_id/cancel': { resource: 'pause', action: 'cancel', target: (x) => x.params.pause_id,
    summary: async (x) => `End the monitoring pause of ${await emp(x)} now` },
  'POST /v1/company/pauses': { resource: 'company_pause', action: 'create', summary: async () => 'Pause monitoring for the whole company' },
  'PATCH /v1/company/pauses/:pause_id': { resource: 'company_pause', action: 'update', target: (x) => x.params.pause_id,
    summary: async () => 'Change the end of the company-wide monitoring pause' },
  'POST /v1/company/pauses/:pause_id/cancel': { resource: 'company_pause', action: 'cancel', target: (x) => x.params.pause_id,
    summary: async () => 'End the company-wide monitoring pause now' },
  'POST /v1/devices/:id/release': { resource: 'device', action: 'release', target: id, summary: async (x) => `Release computer ${await host(x)}` },
  'POST /v1/alerts/:id/resolve': { resource: 'alert', action: 'resolve', target: id,
    summary: async (x) => `Mark an alert on ${(await one(x.c, 'SELECT hostname FROM tamper_events WHERE id = $1', x.params.id)).hostname ?? 'a computer'} as resolved` },
  'POST /v1/block-rules': { resource: 'block_rule', action: 'create',
    summary: async (x) => `Block ${x.body?.type === 'domain' ? 'website ' : ''}${x.body?.pattern}${forDepts(x.body?.departments, '')}`.slice(0, 300) },
  'POST /v1/block-rules/replace': { resource: 'block_rule', action: 'update',
    summary: async (x) => `Change the block of ${x.body?.pattern}${forDepts(x.body?.departments, ' for the whole company')}`.slice(0, 300) },
  'POST /v1/block-rules/delete': { resource: 'block_rule', action: 'delete', summary: async (x) => {
    const { rows } = await x.c.query('SELECT pattern, department FROM block_rules WHERE id = ANY($1::uuid[]) ORDER BY department NULLS FIRST', [x.body?.ids ?? []]);
    return `Unblock ${rows[0]?.pattern ?? 'a website'}${forDepts(rows.map((r) => r.department).filter(Boolean), '')}`.slice(0, 300);
  } },
  'PATCH /v1/block-rules/:id': { resource: 'block_rule', action: 'update', target: id, summary: async (x) => `Change the block of ${await rule('block_rules')(x)}` },
  'DELETE /v1/block-rules/:id': { resource: 'block_rule', action: 'delete', target: id, summary: async (x) => `Unblock ${await rule('block_rules')(x)}` },
  'PUT /v1/policy/removable-storage': { resource: 'removable_storage', action: 'update', summary: async (x) => removableStorageSummary(x.body) },
  'POST /v1/sensitive-domains': { resource: 'sensitive_domain', action: 'create', summary: async (x) => `Make ${x.body?.pattern} a private site` },
  'DELETE /v1/sensitive-domains/:id': { resource: 'sensitive_domain', action: 'delete', target: id,
    summary: async (x) => `Stop treating ${await rule('sensitive_domains')(x)} as a private site` },
  'POST /v1/productivity-rules': { resource: 'productivity_rule', action: 'create',
    summary: async (x) => {
      const ds: string[] = Array.isArray(x.body?.departments) ? x.body.departments : x.body?.department ? [x.body.department] : [];
      return `Count ${x.body?.pattern} as ${CATEGORY[x.body?.category] ?? 'a category'}${ds.length ? ` for the ${ds.join(', ')} department${ds.length > 1 ? 's' : ''}` : ''}`.slice(0, 300); // changes.summary ≤ 300
    } },
  'POST /v1/productivity-rules/replace': { resource: 'productivity_rule', action: 'update',
    summary: async (x) => {
      const ds: string[] = Array.isArray(x.body?.departments) ? x.body.departments : x.body?.department ? [x.body.department] : [];
      return `Change the rule for ${x.body?.pattern} to ${CATEGORY[x.body?.category] ?? 'a category'} for ${ds.length ? ds.join(', ') : 'the whole company'}`.slice(0, 300);
    } },
  'POST /v1/productivity-rules/delete': { resource: 'productivity_rule', action: 'delete',
    summary: async (x) => {
      const { rows } = await x.c.query('SELECT pattern, department FROM productivity_rules WHERE id = ANY($1::uuid[]) ORDER BY department NULLS FIRST', [x.body?.ids ?? []]);
      return `Remove the productivity rule for ${rows[0]?.pattern ?? 'an app or website'}${rows.some((r) => r.department) ? ` in ${rows.map((r) => r.department ?? 'the whole company').join(', ')}` : ''}`.slice(0, 300);
    } },
  'POST /v1/team/invitations': { resource: 'invitation', action: 'create',
    summary: async (x) => `Invite ${x.body?.email} as ${await roleName(x, x.body?.role === 'company_admin' ? undefined : x.body?.role_id)}` },
  'POST /v1/team/invitations/:id/resend': { resource: 'invitation', action: 'resend', target: id, summary: async (x) => `Send the invitation to ${await invitee(x)} again` },
  'DELETE /v1/team/invitations/:id': { resource: 'invitation', action: 'delete', target: id, summary: async (x) => `Cancel the invitation to ${await invitee(x)}` },
  'PATCH /v1/team/users/:id': { resource: 'user', action: 'update', target: id,
    summary: async (x) => `Make ${await person(x)} ${await roleName(x, x.body?.role === 'company_admin' ? undefined : x.body?.role_id)}` },
  'DELETE /v1/team/users/:id': { resource: 'user', action: 'delete', target: id, summary: async (x) => `Remove ${await person(x)} from the team` },
  'PATCH /v1/company/settings': { resource: 'company_settings', action: 'update', summary: async () => 'Change the company settings' },
  'PUT /v1/deployment/min-agent-version': { resource: 'deployment', action: 'update',
    summary: async (x) => (x.body?.min_agent_version ? `Require agent version ${x.body.min_agent_version} or later` : 'Stop requiring a minimum agent version') },
  'POST /v1/roles': { resource: 'role', action: 'create', summary: async (x) => `Create the role ${x.body?.name}` },
  'PATCH /v1/roles/:id': { resource: 'role', action: 'update', target: id, summary: async (x) => `Change the role ${await roleName(x, x.params.id)}` },
  'DELETE /v1/roles/:id': { resource: 'role', action: 'delete', target: id, summary: async (x) => `Delete the role ${await roleName(x, x.params.id)}` },
};

// Staff writes (staff-approvals): every one waits for a second super_admin. Summaries name a company,
// domain, version or email only, never tenant data (D41).
const company = (x: Ctx) => one(x.c, 'SELECT name FROM companies WHERE id = $1', x.params.id).then((r) => r.name ?? 'a company');
const staffInvitee = (x: Ctx) => one(x.c, 'SELECT email FROM invitations WHERE id = $1 AND company_id IS NULL', x.params.id).then((r) => r.email ?? 'someone');
const STAFF_APPROVAL: Record<string, Spec> = {
  'POST /v1/staff/companies': { resource: 'company', action: 'create', summary: async (x) => `Create the company ${x.body?.name} (${x.body?.slug})` },
  'PATCH /v1/staff/companies/:id': { resource: 'company', action: 'update', target: id, summary: async (x) => `Change the details of ${await company(x)}` },
  'POST /v1/staff/companies/:id/suspend': { resource: 'company', action: 'suspend', target: id, summary: async (x) => `Suspend ${await company(x)}` },
  'POST /v1/staff/companies/:id/restore': { resource: 'company', action: 'restore', target: id, summary: async (x) => `Restore ${await company(x)}` },
  'PATCH /v1/staff/companies/:id/custom-domain': { resource: 'custom_domain', action: 'review', target: id,
    summary: async (x) => `${x.body?.status === 'active' ? 'Approve' : 'Reject'} the domain ${x.body?.domain} of ${await company(x)}` },
  'PATCH /v1/staff/companies/:id/license': { resource: 'license', action: 'update', target: id, summary: async (x) => `Change the licence of ${await company(x)}` },
  'POST /v1/staff/companies/:id/license/reissue': { resource: 'license', action: 'reissue', target: id, summary: async (x) => `Replace the licence key of ${await company(x)}` },
  // B39 rides on resource 'license' so it needs no changes_resource_check migration.
  'POST /v1/staff/companies/:id/uninstall-token/reissue': { resource: 'license', action: 'reissue', target: id, summary: async (x) => `Replace the uninstall token of ${await company(x)}` },
  'POST /v1/staff/users/:id/temporary-password': { resource: 'password', action: 'reset', target: id,
    summary: async (x) => `Give ${(await one(x.c, "SELECT email FROM users WHERE id = $1 AND role = 'company_admin'", x.params.id)).email ?? 'a company admin'} a temporary password` },
  'POST /v1/staff/agent-releases': { resource: 'agent_release', action: 'create',
    summary: async (x) => `Publish WorkBeat ${x.body?.version} for ${x.body?.platform === 'macos' ? 'Mac' : 'Windows'} and update every computer to it` },
  'POST /v1/staff/sensitive-domains': { resource: 'platform_sensitive_domain', action: 'create', summary: async (x) => `Make ${x.body?.pattern} a WorkBeat private site` },
  'POST /v1/staff/sensitive-domains/import': { resource: 'platform_sensitive_domain', action: 'import',
    summary: async (x) => `Import ${x.result?.data?.created ?? 0} WorkBeat private sites from a CSV file` },
  'DELETE /v1/staff/sensitive-domains/:id': { resource: 'platform_sensitive_domain', action: 'delete', target: id,
    summary: async (x) => `Stop treating ${(await one(x.c, 'SELECT pattern FROM platform_sensitive_domains WHERE id = $1', x.params.id)).pattern ?? 'a site'} as a WorkBeat private site` },
  'POST /v1/staff/invitations': { resource: 'staff_invitation', action: 'create', summary: async (x) => `Invite ${x.body?.email} to the WorkBeat staff` },
  'POST /v1/staff/invitations/:id/resend': { resource: 'staff_invitation', action: 'resend', target: id, summary: async (x) => `Send the staff invitation to ${await staffInvitee(x)} again` },
  'DELETE /v1/staff/invitations/:id': { resource: 'staff_invitation', action: 'delete', target: id, summary: async (x) => `Cancel the staff invitation to ${await staffInvitee(x)}` },
  'DELETE /v1/staff/users/:id': { resource: 'staff_user', action: 'delete', target: id, summary: async (x) => `Remove ${await person(x)} from the WorkBeat staff` },
};

const key = (req: FastifyRequest) => `${req.method} ${req.routeOptions.url}`;
export const isApprovalRoute = (req: FastifyRequest) => !!APPROVAL[key(req)];
export const isStaffApprovalRoute = (req: FastifyRequest) => !!STAFF_APPROVAL[key(req)];

// An approved change's replay carries this per-process secret, so it runs instead of waiting again.
const REPLAY = randomBytes(32).toString('hex');
export const isReplay = (req: FastifyRequest) => req.headers['x-workbeat-replay'] === REPLAY;

// 202 with the pending change, sent through the error filter so every handler stays unchanged.
export class Accepted extends ApiError {
  constructor(public change: unknown) { super(202, 'PENDING_APPROVAL', 'Waiting for approval'); }
  body() { return { data: { change: this.change } }; }
}

const NOTIFY_MINUTES = 15;
export const CHANGE = `ch.id, ch.status, ch.resource, ch.action, ch.target_id, ch.summary,
  json_build_object('id', rq.id, 'name', rq.name) AS requested_by, ch.requested_at,
  CASE WHEN dc.id IS NULL THEN NULL ELSE json_build_object('id', dc.id, 'name', dc.name) END AS decided_by,
  ch.decided_at, ch.reason, ch.error
  FROM changes ch JOIN users rq ON rq.id = ch.requested_by LEFT JOIN users dc ON dc.id = ch.decided_by`;

// Called by portalUser (company) or staffUser (staff, company_id null) for a write that waits for approval:
// Db.tx runs the handler, rolls it back, then calls this on the same connection to store the change.
export function deferAsChange(c: Tx, req: FastifyRequest, user: { id: string; company_id: string | null }) {
  const staff = user.company_id === null;
  const spec = (staff ? STAFF_APPROVAL : APPROVAL)[key(req)];
  c.dryRun = async (result: unknown) => {
    await c.query('BEGIN');
    try {
      if (staff) await c.query("SELECT set_config('app.scope', 'staff', true)");
      else await c.tenant(user.company_id!);
      const x: Ctx = { c, params: req.params as Record<string, string>, body: req.body, result };
      const body = typeof req.body === 'string' ? req.body : req.body === undefined ? null : JSON.stringify(req.body);
      const { rows: [{ recent }] } = await c.query(
        // requested_at bounds it on changes_company / changes_staff (notified_at is set at insert, so equal to requested_at).
        `SELECT EXISTS (SELECT 1 FROM changes WHERE company_id IS NOT DISTINCT FROM $2::uuid AND requested_at > now() - make_interval(mins => $1)
           AND notified_at > now() - make_interval(mins => $1)) AS recent`, [NOTIFY_MINUTES, user.company_id]);
      const { rows: [{ id: changeId }] } = await c.query(
        `INSERT INTO changes (company_id, resource, action, target_id, summary, method, path, content_type, body, requested_by, notified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $11 THEN NULL ELSE now() END) RETURNING id`,
        [user.company_id, spec.resource, spec.action, spec.target?.(x) ?? null, (await spec.summary(x)).slice(0, 300), req.method, req.url,
         typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : null, body, user.id, recent],
      );
      const { rows: [change] } = await c.query(`SELECT ${CHANGE} WHERE ch.id = $1`, [changeId]);
      const checkers = recent ? [] : (await c.query(staff
        ? "SELECT email FROM users WHERE role = 'super_admin' AND disabled_at IS NULL AND id <> $1"
        : "SELECT email FROM users WHERE company_id = app_company_id() AND role = 'company_admin' AND disabled_at IS NULL AND id <> $1", [user.id])).rows;
      await c.query('COMMIT');
      const page = `${config().PORTAL_URL}${staff ? '/staff/approvals' : '/approvals'}`;
      for (const a of checkers)
        void sendMail(a.email, 'A change is waiting for your approval in WorkBeat',
          `${change.requested_by.name} asked for a change in WorkBeat:\n\n${change.summary}\n\nReview it on the Approvals page: ${page}`)
          .catch(() => console.error(JSON.stringify({ t: new Date(), level: 'error', err: 'change_email_failed' })));
      throw new Accepted(change);
    } catch (e) {
      if (!(e instanceof Accepted)) await c.query('ROLLBACK').catch(() => {});
      throw e;
    }
  };
}

// The one who asked hears how their change ended.
export function mailDecision(to: string | undefined, change: any) {
  if (!to) return;
  const what = { approved: 'was approved and applied', rejected: 'was rejected', failed: 'could not be applied' }[change.status as string];
  const extra = change.status === 'rejected' && change.reason ? `\n\nReason: ${change.reason}`
    : change.status === 'failed' ? `\n\nWhy: ${change.error?.message}` : '';
  void sendMail(to, `Your WorkBeat change ${what}`, `Your change "${change.summary}" ${what}.${extra}`)
    .catch(() => console.error(JSON.stringify({ t: new Date(), level: 'error', err: 'change_email_failed' })));
}

// Approval replays a stored request through the app itself (set in main.ts).
type Injected = { statusCode: number; body: string };
let injector: ((o: { method: string; url: string; headers: Record<string, string>; payload?: string }) => Promise<Injected>) | undefined;
export const setInjector = (f: typeof injector) => { injector = f; };
export function replay(o: { method: string; url: string; headers: Record<string, string>; payload?: string }) {
  if (!injector) throw new Error('injector not set');
  return injector({ ...o, headers: { ...o.headers, 'x-workbeat-replay': REPLAY } });
}
