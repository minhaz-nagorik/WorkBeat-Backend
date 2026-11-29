// alertLabel, alertLine and clockGap (slack-alerts, name-alerts-by-reason, clock-time-changed). Pure: no database, no mail sent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertLabel, alertLine, clockGap } from './mail';

test('a settings alert is named by its reason', () => {
  assert.equal(alertLabel('config_changed', { reason: 'service_disabled', source: 'launch_daemon' }), 'WorkBeat service disabled');
  assert.equal(alertLabel('config_changed', { reason: 'uninstalled' }), 'Uninstalled with the token');
  assert.equal(alertLabel('config_changed', { reason: 'sip_disabled', csr_config: 2 }), 'Mac protection turned off');
});

test('a missing, unknown or non-text reason keeps the type label', () => {
  for (const detail of [undefined, null, {}, { source: 'launch_daemon', change: 'modified' }, { reason: 'brand_new' }, { reason: 'toString' }, { reason: 7 }])
    assert.equal(alertLabel('config_changed', detail as Record<string, unknown> | null | undefined), 'WorkBeat settings edited');
});

test('other types keep their own label whatever the detail', () => {
  assert.equal(alertLabel('hosts_modified', { reason: 'uninstalled' }), 'Website blocking changed');
  assert.equal(alertLabel('brand_new_type'), 'brand new type');
});

test('a digest line names the reason', () => {
  const line = alertLine({ event_type: 'config_changed', detail: { reason: 'uninstalled' }, hostname: 'mac-1', employee: 'E',
    occurred_at: new Date(Date.UTC(2026, 10, 26, 7, 13)) }, 'Asia/Dhaka');
  assert.equal(line, '• Uninstalled with the token on mac-1 (E), 26 Nov 2026, 1:13 PM');
});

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
