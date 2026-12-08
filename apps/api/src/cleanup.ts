// POST /cron/cleanup (run-scheduled-jobs `data-retention`, B15): partitions (created ahead, dropped past
// 90 days), then each company's activity past its retention, old ingest_batches, resolved tamper events and ended USB connections,
// then screenshots past retention or never confirmed: their R2 files first, then their rows (task 3.2).
import { LIMITS } from './contract';
import { thumbPath } from './storage';
import { add, JobTx, Rows } from './usage';

/** Deletes one screenshot object; a missing object counts as deleted (Storage.remove ignores 404). */
export type RemoveObject = (path: string) => Promise<void>;

const DAY = 24 * 3600 * 1000;
const ACTIVITY: [table: string, col: string][] = [
  ['app_sessions', 'started_at'], ['url_visits', 'visited_at'], ['activity_buckets', 'bucket_start'], ['idle_intervals', 'started_at'],
];

type Result = { skipped: boolean; more: boolean };

export async function cleanupJob(tx: JobTx, rows: Rows, remove: RemoveObject): Promise<Result> {
  const start = new Date(), t0 = Date.now();
  const late = () => Date.now() - t0 > LIMITS.cleanupBudgetMs;

  // Retention is read once, at the run's start; every cut-off is fixed to that moment (task 3.6).
  // Whole months past the 90-day maximum (B13) go first: no retention is longer, and a run that
  // ends on its budget must not leave them for ever.
  const first = await tx(async (c) => {
    await c.query('SELECT cron_ensure_month_partitions()');
    add(rows, 'partitions_dropped', (await c.query('SELECT cron_drop_old_partitions(90) AS n')).rows[0].n);
    const { rows: cos } = await c.query('SELECT id, data_retention_days AS days FROM companies ORDER BY id');
    return cos as { id: string; days: number }[];
  });
  if (!first) return { skipped: true, more: false };
  const cutoff = (days: number) => new Date(start.getTime() - days * DAY);

  // Activity, oldest first. A batch is one company day of one table: the time range lets Postgres
  // skip other months' partitions. A row exactly at the cut-off is kept (strict <).
  // shortcut: the indexes lead with (company_id, employee_id), so each batch reads the company's
  // index entries for the month; add (company_id, <time>) indexes if the load test (3.5) says so.
  for (const co of first.value) {
    const cut = cutoff(co.days);
    for (const [t, col] of ACTIVITY) {
      const oldest = await tx(async (c) => (await c.query(`SELECT min(${col}) AS m FROM ${t} WHERE company_id = $1 AND ${col} < $2`, [co.id, cut])).rows[0].m as Date | null);
      if (!oldest) return { skipped: false, more: true };
      for (let from = oldest.value; from && from < cut;) {
        if (late()) return { skipped: false, more: true };
        const to = new Date(Math.min(from.getTime() + DAY, cut.getTime()));
        const done = await tx(async (c) => add(rows, t, (await c.query(
          `DELETE FROM ${t} WHERE company_id = $1 AND ${col} >= $2 AND ${col} < $3`, [co.id, from, to])).rowCount));
        if (!done) return { skipped: false, more: true }; // another run holds the lock: it carries on
        from = to;
      }
    }
  }

  // Short-lived and resolved records, in batches. Open tamper events stay: device status depends on them.
  const sweeps: [string, string, unknown[]][] = [
    ['ingest_batches', 'received_at < $1', [new Date(start.getTime() - LIMITS.ingestBatchKeepDays * DAY)]],
    ...first.value.map((co): [string, string, unknown[]] =>
      ['tamper_events', 'company_id = $1 AND resolved_at IS NOT NULL AND occurred_at < $2', [co.id, cutoff(co.days)]]),
    // Ended USB connections past retention, by when they ended; one still open is connected now and stays.
    // connected_at < cut-off is implied, and lets the feed index find them.
    ...first.value.map((co): [string, string, unknown[]] =>
      ['usb_connections', 'company_id = $1 AND connected_at < $2 AND removed_at < $2', [co.id, cutoff(co.days)]]),
  ];
  for (const [t, where, params] of sweeps) {
    for (;;) {
      if (late()) return { skipped: false, more: true };
      const n = await tx(async (c) => (await c.query(
        `DELETE FROM ${t} WHERE ctid = ANY(ARRAY(SELECT ctid FROM ${t} WHERE ${where} LIMIT ${LIMITS.cleanupBatchRows}))`, params)).rowCount ?? 0);
      if (!n) return { skipped: false, more: true };
      add(rows, t, n.value);
      if (n.value < LIMITS.cleanupBatchRows) break;
    }
  }

  // Screenshots: past the company's retention by captured_at, or still pending a day after the
  // upload URL was issued. Objects first, then only the rows whose objects are gone; a row whose
  // delete failed stays for the next night, and the id cursor moves past it so this run cannot spin.
  // A full batch's worth of failures in a row means Storage is down: stop with more: false, because the
  // scheduler calls again on more: true and would only repeat the failures.
  const pendingCut = new Date(start.getTime() - DAY);
  let failing = 0; // deletes failed since the last one that worked
  shots: for (const co of first.value) {
    for (let after = '00000000-0000-0000-0000-000000000000'; ;) {
      if (late()) return { skipped: false, more: true };
      const batch = await tx(async (c) => (await c.query(
        `SELECT id, storage_path, thumb_bytes FROM screenshots
          WHERE company_id = $1 AND id > $4 AND (captured_at < $2 OR (status = 'pending' AND created_at < $3))
          ORDER BY id LIMIT ${LIMITS.cleanupScreenshotBatch}`, [co.id, cutoff(co.days), pendingCut, after])).rows as
          { id: string; storage_path: string; thumb_bytes: number | null }[]);
      if (!batch) return { skipped: false, more: true };
      if (!batch.value.length) break;
      const gone = await removeAll(batch.value, remove);
      add(rows, 'screenshot_delete_failed', batch.value.length - gone.length);
      failing = gone.length ? 0 : failing + batch.value.length;
      if (failing >= LIMITS.cleanupScreenshotBatch) break shots;
      if (gone.length) {
        const n = await tx(async (c) => {
          await c.query("SELECT set_config('app.files_removed', 'on', true)"); // files already gone: the 0028 trigger queues none
          return (await c.query('DELETE FROM screenshots WHERE id = ANY($1::uuid[])', [gone])).rowCount;
        });
        if (!n) return { skipped: false, more: true };
        add(rows, 'screenshots', n.value);
      }
      if (batch.value.length < LIMITS.cleanupScreenshotBatch) break;
      after = batch.value[batch.value.length - 1].id;
    }
  }
  // Files of screenshot rows a cascade removed, a deleted employee's above all (delete-employees, 0028).
  for (let failed = 0; ;) {
    if (late()) return { skipped: false, more: true };
    const batch = await tx(async (c) => (await c.query(
      `SELECT storage_path AS id, storage_path, CASE WHEN has_thumb THEN 1 END AS thumb_bytes FROM storage_deletions
        ORDER BY queued_at, storage_path OFFSET $1 LIMIT ${LIMITS.cleanupScreenshotBatch}`, [failed])).rows as
        { id: string; storage_path: string; thumb_bytes: number | null }[]);
    if (!batch) return { skipped: false, more: true };
    if (!batch.value.length) break;
    const gone = await removeAll(batch.value, remove);
    add(rows, 'screenshot_delete_failed', batch.value.length - gone.length);
    failed += batch.value.length - gone.length; // skipped this run, tried again next run
    if (gone.length) {
      const n = await tx(async (c) => (await c.query('DELETE FROM storage_deletions WHERE storage_path = ANY($1::text[])', [gone])).rowCount);
      if (!n) return { skipped: false, more: true };
      add(rows, 'screenshot_files', n.value);
    } else break;
    if (batch.value.length < LIMITS.cleanupScreenshotBatch) break;
  }
  return { skipped: false, more: false };
}

// Deletes each screenshot's object and thumbnail, a few at a time; returns the ids fully removed.
async function removeAll(shots: { id: string; storage_path: string; thumb_bytes: number | null }[], remove: RemoveObject) {
  const gone: string[] = [];
  let i = 0;
  const worker = async () => {
    for (let s; (s = shots[i++]);) {
      try {
        if (s.thumb_bytes !== null) await remove(thumbPath(s.storage_path));
        await remove(s.storage_path);
        gone.push(s.id);
      } catch { /* row kept for the next run; counted, not logged */ }
    }
  };
  await Promise.all(Array.from({ length: LIMITS.cleanupStorageParallel }, worker));
  return gone;
}
