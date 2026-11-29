// alertLabel and alertLine (slack-alerts, name-alerts-by-reason). Pure: no database, no mail sent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertLabel, alertLine } from './mail';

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
