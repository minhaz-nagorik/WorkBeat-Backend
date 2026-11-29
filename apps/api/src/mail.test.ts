// Alert text: the Windows clock alert names the gap from detail.offset_seconds. No database needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertLine, clockGap } from './mail';

test('a clock alert reads as Time changed with the gap', () => {
  assert.equal(clockGap(3720), 'PC clock 1 h 2 min ahead');
  assert.equal(clockGap(-600), 'PC clock 10 min behind');
  assert.equal(clockGap(7200), 'PC clock 2 h ahead');
  assert.equal(clockGap(undefined), null);
  const at = new Date('2026-11-26T07:13:00Z');
  assert.equal(alertLine({ event_type: 'clock_tampered', detail: { offset_seconds: 3720 }, hostname: 'pc-1', employee: 'Ada', occurred_at: at }, 'Asia/Dhaka'),
    '• Time changed (PC clock 1 h 2 min ahead) on pc-1 (Ada), 26 Nov 2026, 1:13 PM');
  // Mac clock alerts carry step_seconds, not offset_seconds: label only.
  assert.equal(alertLine({ event_type: 'clock_tampered', detail: { step_seconds: -900 }, hostname: 'mac-1', employee: null, occurred_at: at }, 'Asia/Dhaka'),
    '• Time changed on mac-1, 26 Nov 2026, 1:13 PM');
});
