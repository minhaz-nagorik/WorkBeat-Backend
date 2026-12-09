import assert from 'node:assert/strict';
import { test } from 'node:test';
import { uploadMail, uploads } from './agent-uploads';

test('only agent package keys count as uploads', () => {
  assert.deepEqual(uploads([
    'agents/macos/1.0.3/WorkBeat.pkg', 'agents/windows/1.2.0/WorkBeatSetup.exe',
    'agents/macos/1.0.3/notes.txt', 'agents/linux/1.0.0/WorkBeat.pkg', 'agents/macos/beta/WorkBeat.pkg', 'setup/WorkBeat-Setup-mac.zip',
  ]), [{ platform: 'macos', version: '1.0.3' }, { platform: 'windows', version: '1.2.0' }]);
});

test('the email names the platform, the version and the releases page', () => {
  const m = uploadMail('macos', '1.0.3', 'https://console.example');
  assert.match(m.subject, /1\.0\.3 for macOS/);
  assert.match(m.text, /Installed Macs update/);
  assert.match(m.text, /https:\/\/console\.example\/staff\/releases\n/);
});
