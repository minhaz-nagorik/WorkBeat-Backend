-- B41: one agent per platform (one .pkg for every Mac, one .msi for every Windows computer) and only the newest
-- version is supported, so releases have no architecture and are never withdrawn.
--   * Pending withdraw requests are cancelled; decided ones stay as history ('withdraw' stays a valid action).
--   * Withdrawn releases are deleted, or dropping withdrawn_at would offer them again.
--   * A Windows version published as both x64 and arm64 keeps its x64 row (the one the old 422 named).

UPDATE changes SET status = 'cancelled', decided_at = now()
 WHERE resource = 'agent_release' AND action = 'withdraw' AND status = 'pending';

DELETE FROM agent_releases WHERE withdrawn_at IS NOT NULL;

DELETE FROM agent_releases a USING agent_releases b
 WHERE a.product = b.product AND a.platform = b.platform AND a.version = b.version
   AND a.arch = 'arm64' AND b.arch = 'x64';

-- Drops UNIQUE (product, platform, arch, version) and the arch CHECK with the column.
ALTER TABLE agent_releases DROP COLUMN arch, DROP COLUMN withdrawn_at;
ALTER TABLE agent_releases ADD CONSTRAINT agent_releases_one_per_version UNIQUE (product, platform, version);
