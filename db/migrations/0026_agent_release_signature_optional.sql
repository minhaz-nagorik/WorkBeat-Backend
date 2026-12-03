-- B40: a macOS agent release no longer carries a signature string. Developers upload a Developer ID signed,
-- notarized package to R2 and the agent checks that signature itself before installing (Mac CHANGELOG 143),
-- so staff publish by version only. 0006's macOS-needs-a-signature rule refused every macOS publish.
-- An empty signature is still refused (agent_releases_signature_not_empty).
BEGIN;
ALTER TABLE agent_releases DROP CONSTRAINT agent_releases_macos_signed;
COMMIT;
