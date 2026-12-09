// synthetic-input-alerts (B37): a stored bucket whose active input came from software, or from somewhere
// the agent's tap could not see, raises one open synthetic_input tamper event per device.
import { LIMITS } from './contract';
import { tamperAlert } from './mail';

type Q = { query: (q: string, v: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }> };
export type InputOrigin = {
  measured_samples: number;
  synthetic_samples: number;
  unattributed_samples: number;
  synthetic_sources: { source: string; events: number }[];
};
export type OriginBucket = { bucket_start: Date; input_origin?: InputOrigin };

// Every program counts: there is no allow-list (B37), an admin judges and resolves the alert.
const qualifies = (o: InputOrigin) =>
  o.synthetic_samples >= LIMITS.syntheticAlertSamples || o.unattributed_samples >= LIMITS.unattributedAlertSamples;

// The event's detail: the worst qualifying bucket and how many qualified; null when none did.
export function syntheticFinding(buckets: OriginBucket[]) {
  const hits = buckets.filter((b) => b.input_origin && qualifies(b.input_origin));
  if (!hits.length) return null;
  const score = (b: OriginBucket) => (b.input_origin!.synthetic_samples + b.input_origin!.unattributed_samples);
  const worst = hits.reduce((a, b) => (score(b) > score(a) ? b : a));
  const o = worst.input_origin!;
  return {
    bucket_start: worst.bucket_start.toISOString(),
    measured_samples: o.measured_samples,
    synthetic_samples: o.synthetic_samples,
    unattributed_samples: o.unattributed_samples,
    synthetic_sources: o.synthetic_sources,
    buckets: hits.length,
  };
}

// Inside the ingest transaction. Returns the alert to send after commit (a rolled-back batch sends nothing).
// shortcut: paused (owner, 9 Dec 2026), unattributed input raised too many false alerts. Buckets still store
// input_origin and synthetic samples still leave activity; set to false to bring the alert back.
const ALERT_PAUSED = true;

export async function raiseSyntheticInput(c: Q, deviceId: string, buckets: OriginBucket[]): Promise<() => void> {
  if (ALERT_PAUSED) return () => {};
  const detail = syntheticFinding(buckets);
  if (!detail) return () => {};
  // Two batches of one device at once must not both open an event.
  await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`synthetic_input:${deviceId}`]);
  const open = await c.query(
    `UPDATE tamper_events SET repeat_count = repeat_count + 1
      WHERE device_id = $1 AND event_type = 'synthetic_input' AND resolved_at IS NULL RETURNING id`, [deviceId]);
  if (open.rows.length) return () => {};
  const { rows: [t] } = await c.query(
    `INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, detail, occurred_at)
     SELECT gen_random_uuid(), company_id, id, hostname, 'synthetic_input', $2, now() FROM devices WHERE id = $1 RETURNING id`,
    [deviceId, JSON.stringify(detail)]);
  return t ? tamperAlert(c, t.id) : () => {};
}
