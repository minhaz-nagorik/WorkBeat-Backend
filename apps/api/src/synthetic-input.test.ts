// syntheticFinding (synthetic-input-alerts, B37). Pure: no database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITS } from './contract';
import { syntheticFinding, type OriginBucket } from './synthetic-input';

const at = (m: number) => new Date(Date.UTC(2026, 10, 29, 9, m));
const bucket = (m: number, synthetic: number, unattributed = 0, sources = [{ source: 'python3.11', events: 40 }]): OriginBucket => ({
  bucket_start: at(m),
  input_origin: { measured_samples: 20, synthetic_samples: synthetic, unattributed_samples: unattributed, synthetic_sources: sources },
});

test('a bucket at the synthetic threshold raises a finding', () => {
  const f = syntheticFinding([bucket(0, LIMITS.syntheticAlertSamples)]);
  assert.equal(f?.synthetic_samples, LIMITS.syntheticAlertSamples);
  assert.equal(f?.buckets, 1);
});

test('below both thresholds there is no finding', () => {
  assert.equal(syntheticFinding([bucket(0, LIMITS.syntheticAlertSamples - 1, LIMITS.unattributedAlertSamples - 1)]), null);
});

test('buckets without an input origin are ignored', () => {
  assert.equal(syntheticFinding([{ bucket_start: at(0) }]), null);
});

test('the worst bucket is named and every qualifying bucket counted', () => {
  const f = syntheticFinding([bucket(0, 4), bucket(10, 12), bucket(20, 1)]);
  assert.equal(f?.bucket_start, at(10).toISOString());
  assert.equal(f?.buckets, 2);
});

test('every program raises a finding: there is no allow-list', () => {
  assert.ok(syntheticFinding([bucket(0, 12, 0, [{ source: 'com.apple.screensharing.agent', events: 900 }])]));
  assert.ok(syntheticFinding([bucket(0, 0, LIMITS.unattributedAlertSamples, [])]));
});

test('the contract keeps a valid input origin and drops an impossible one, never the batch', async () => {
  const { activityBody } = await import('./contract');
  const base = { bucket_start: 1_800_000_000_000, active_samples: 18, total_samples: 20 };
  const origin = { measured_samples: 18, synthetic_samples: 12, unattributed_samples: 0, synthetic_sources: [{ source: 'x', events: 3 }] };
  const ok = activityBody.parse({ batch_id: crypto.randomUUID(), activity_buckets: [{ ...base, input_origin: origin }] });
  assert.deepEqual(ok.activity_buckets[0].input_origin, origin);
  const tooMany = { ...origin, synthetic_samples: 19 };
  const overTotal = { ...origin, measured_samples: 19 }; // above active_samples 18, within total 20
  const bad = activityBody.parse({ batch_id: crypto.randomUUID(), activity_buckets: [
    { ...base, input_origin: tooMany }, { ...base, input_origin: overTotal }, { ...base, input_origin: 'nope' }] });
  assert.deepEqual(bad.activity_buckets.map((b) => b.input_origin), [undefined, undefined, undefined]);
  const none = activityBody.parse({ batch_id: crypto.randomUUID(), activity_buckets: [base] });
  assert.equal(none.activity_buckets[0].input_origin, undefined);
});
