-- Which uploaded agent packages WorkBeat staff were emailed about (B50): one email per platform and version.
-- No tenant data, so no RLS, like agent_releases.
BEGIN;
CREATE TABLE agent_upload_notices (
  platform    text NOT NULL CHECK (platform IN ('macos', 'windows')),
  version     text NOT NULL,
  notified_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (platform, version)
);
GRANT SELECT, INSERT ON agent_upload_notices TO workbeat_api;
COMMIT;
