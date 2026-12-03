// upload-agent refuses a Mac package the agent would refuse (Mac CHANGELOG 143): same parsing as PackageSignature.
// Usage: node --test dist/upload-agent.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAC_TEAM_ID, notarized, signedBy } from './scripts/upload-agent';

const signed = (leaf: string, status = 'signed by a developer certificate issued by Apple for distribution') => `Package "WorkBeat.pkg":
   Status: ${status}
   Signed with a trusted timestamp on: 2026-12-03 10:00:00 +0000
   Certificate Chain:
    1. ${leaf}
       Expires: 2031-12-03 10:00:00 +0000
    2. Developer ID Certification Authority
    3. Apple Root CA
`;

test('a Developer ID Installer package of the team is signed by it', () => {
  assert.equal(signedBy(MAC_TEAM_ID, signed(`Developer ID Installer: Nagorik Technologies (${MAC_TEAM_ID})`)), true);
});

test('another team, an Application certificate, a non-distribution status or no signature are refused', () => {
  assert.equal(signedBy(MAC_TEAM_ID, signed('Developer ID Installer: Someone Else (ABCDE12345)')), false);
  assert.equal(signedBy(MAC_TEAM_ID, signed(`Developer ID Application: Nagorik Technologies (${MAC_TEAM_ID})`)), false);
  assert.equal(signedBy(MAC_TEAM_ID, signed(`Developer ID Installer: Nagorik Technologies (${MAC_TEAM_ID})`,
    'signed by a certificate trusted by Mac OS X')), false);
  assert.equal(signedBy(MAC_TEAM_ID, 'Package "WorkBeat.pkg":\n   Status: no signature\n'), false);
});

test('only a notarized assessment counts', () => {
  assert.equal(notarized('WorkBeat.pkg: accepted\nsource=Notarized Developer ID\norigin=Developer ID Installer: X (Y)\n'), true);
  assert.equal(notarized('WorkBeat.pkg: accepted\nsource=Developer ID\n'), false);
  // Gatekeeper off (checked on macOS 12.7, 3 Dec 2026): spctl still names the source, so the check still passes.
  assert.equal(notarized('WorkBeat.pkg: accepted\nsource=Notarized Developer ID\noverride=security disabled\n'), true);
});
