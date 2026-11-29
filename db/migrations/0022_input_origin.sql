-- B37: a bucket's input origin (the macOS agent's ADR 0022) and the synthetic_input alert.
-- measured_samples 0 means the agent sent no input origin for that bucket. Only active samples are
-- measured, so active_samples - synthetic_samples, what reports count as activity, is never negative.
BEGIN;
ALTER TABLE activity_buckets
  ADD COLUMN measured_samples     int NOT NULL DEFAULT 0,
  ADD COLUMN synthetic_samples    int NOT NULL DEFAULT 0,
  ADD COLUMN unattributed_samples int NOT NULL DEFAULT 0,
  ADD COLUMN synthetic_sources    jsonb NOT NULL DEFAULT '[]',
  ADD CONSTRAINT activity_buckets_input_origin_check CHECK (
    synthetic_samples >= 0 AND unattributed_samples >= 0
    AND synthetic_samples + unattributed_samples <= measured_samples AND measured_samples <= active_samples
    AND jsonb_typeof(synthetic_sources) = 'array');

-- Backend-only, like duplicate_device_id (D46).
ALTER TABLE tamper_events DROP CONSTRAINT tamper_events_event_type_check;
ALTER TABLE tamper_events ADD CONSTRAINT tamper_events_event_type_check CHECK (event_type IN
  ('process_restart', 'hosts_modified', 'config_changed', 'clock_tampered', 'permission_revoked', 'offline',
   'duplicate_device_id', 'synthetic_input'));
CREATE INDEX tamper_events_open_synthetic ON tamper_events (device_id)
  WHERE event_type = 'synthetic_input' AND resolved_at IS NULL;

-- Every company is alerted to it, as it was to each type before; an admin can turn it off.
UPDATE companies SET alert_email = jsonb_set(alert_email, '{types}', (alert_email -> 'types') || '["synthetic_input"]')
  WHERE NOT (alert_email -> 'types') ? 'synthetic_input';
ALTER TABLE companies ALTER COLUMN alert_email SET DEFAULT
  '{"roles": ["company_admin"], "types": ["process_restart", "hosts_modified", "config_changed", "clock_tampered", "permission_revoked", "offline", "duplicate_device_id", "synthetic_input"], "delivery": "instant"}';
COMMIT;
