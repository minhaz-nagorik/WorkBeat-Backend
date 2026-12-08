-- B48: the backend-only phone_file_access alert, raised when a phone was not blocked while removable storage
-- blocking is on for its employee (control-usb-devices). One open event per device.
BEGIN;
ALTER TABLE tamper_events DROP CONSTRAINT tamper_events_event_type_check;
ALTER TABLE tamper_events ADD CONSTRAINT tamper_events_event_type_check CHECK (event_type IN
  ('process_restart', 'hosts_modified', 'config_changed', 'clock_tampered', 'permission_revoked', 'offline',
   'duplicate_device_id', 'synthetic_input', 'phone_file_access'));

-- Every company is alerted to it, as to each type before; an admin can turn it off.
UPDATE companies SET alert_email = jsonb_set(alert_email, '{types}', (alert_email -> 'types') || '["phone_file_access"]')
  WHERE NOT (alert_email -> 'types') ? 'phone_file_access';
ALTER TABLE companies ALTER COLUMN alert_email SET DEFAULT
  '{"roles": ["company_admin"], "types": ["process_restart", "hosts_modified", "config_changed", "clock_tampered", "permission_revoked", "offline", "duplicate_device_id", "synthetic_input", "phone_file_access"], "delivery": "instant"}';
COMMIT;
