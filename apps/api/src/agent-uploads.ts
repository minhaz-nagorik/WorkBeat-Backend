// POST /cron/agent-uploads, hourly (B50): emails every WorkBeat staff member once about each agent package uploaded
// to R2 (pnpm upload-agent) that is not published yet, with a link to Agent releases. Installed agents update only
// to a published release, so an upload nobody publishes would reach nobody.
import { config } from './core';
import { sendMail } from './mail';
import { Storage } from './storage';
import { add, JobTx, Rows } from './usage';

const KEY = /^agents\/(macos|windows)\/(\d+\.\d+\.\d+)\/(?:WorkBeat\.pkg|WorkBeatSetup\.exe)$/; // packagePath in staff.controller.ts

/** The platform and version of each agent package key; other keys are ignored. */
export const uploads = (keys: string[]) =>
  keys.flatMap((k) => { const m = KEY.exec(k); return m ? [{ platform: m[1], version: m[2] }] : []; });

export function uploadMail(platform: string, version: string, portal: string) {
  const name = platform === 'macos' ? 'macOS' : 'Windows', devices = platform === 'macos' ? 'Macs' : 'Windows PCs';
  return {
    subject: `WorkBeat ${version} for ${name} uploaded: publish it`,
    text: `WorkBeat Agent ${version} for ${name} was uploaded and is ready to publish.\n\n` +
      `Installed ${devices} update to it only after it is published. Add ${name} ${version} in Agent releases:\n` +
      `${portal}/staff/releases\n\nIf it was uploaded by mistake, ignore this email.`,
  };
}

export async function agentUploadsJob(tx: JobTx, rows: Rows, storage: Storage) {
  const found = uploads(await storage.agentKeys());
  const r = await tx(async (c) => {
    const fresh: { platform: string; version: string }[] = [];
    for (const u of found) {
      const { rowCount } = await c.query(
        `INSERT INTO agent_upload_notices (platform, version) SELECT $1, $2
          WHERE NOT EXISTS (SELECT 1 FROM agent_releases WHERE product = 'agent' AND platform = $1 AND version = $2)
         ON CONFLICT DO NOTHING`, [u.platform, u.version]);
      if (rowCount) fresh.push(u);
    }
    const to = fresh.length ? (await c.query("SELECT email FROM users WHERE role = 'super_admin' AND disabled_at IS NULL", [])).rows : [];
    return { fresh, to: to.map((u) => u.email as string) };
  });
  if (!r) return { skipped: true, more: false };
  // After the commit, like the alert digest: a failed send is logged, never retried (the notice is kept).
  for (const u of r.value.fresh) {
    const { subject, text } = uploadMail(u.platform, u.version, config().PORTAL_URL);
    for (const to of r.value.to) {
      await sendMail(to, subject, text).catch((e) =>
        console.error(JSON.stringify({ t: new Date(), level: 'error', msg: 'agent_upload_mail_failed', err: (e as Error)?.message })));
    }
    add(rows, 'agent_upload_notices', 1);
  }
  return { skipped: false, more: false };
}
