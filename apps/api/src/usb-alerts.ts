// control-usb-devices (B48): any phone, blocked or not, while storage blocking is on for its employee raises the
// backend-only tamper event phone_file_access; detail.blocked says whether file sharing was stopped.
import { tamperAlert } from './mail';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = { query: (q: string, v: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }> };

// Inside the ingest transaction. Returns the alert to send after commit.
export async function raisePhoneFileAccess(c: Q, deviceId: string, name: string, manufacturer: string | null, blocked: boolean): Promise<() => void> {
  const { rows: [d] } = await c.query('SELECT removable_storage_blocked(employee_id) AS on FROM devices WHERE id = $1', [deviceId]);
  if (!d?.on) return () => {};
  // One open event per device: plugging in again adds to it (as synthetic_input, B37).
  await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`phone_file_access:${deviceId}`]);
  const open = await c.query(
    `UPDATE tamper_events SET repeat_count = repeat_count + 1
      WHERE device_id = $1 AND event_type = 'phone_file_access' AND resolved_at IS NULL RETURNING id`, [deviceId]);
  if (open.rows.length) return () => {};
  const { rows: [t] } = await c.query(
    `INSERT INTO tamper_events (id, company_id, device_id, hostname, event_type, detail, occurred_at)
     SELECT gen_random_uuid(), company_id, id, hostname, 'phone_file_access', $2, now() FROM devices WHERE id = $1 RETURNING id`,
    [deviceId, JSON.stringify({ name, manufacturer, blocked })]);
  return t ? tamperAlert(c, t.id) : () => {};
}
