import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesSource = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('rules declare rules_version 2 and default-deny safety net first', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('rules require email_verified == true for admin writes and sign-in for chat writes', () => {
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /request\.auth\.token\.email == 'tocktick637@gmail\.com'/);
  assert.match(rulesSource, /allow create: if isSignedIn\(\)/);
});

test('rules enforce strict keys, string size limits, and server timestamps', () => {
  assert.match(rulesSource, /isValidSiteConfig\(incoming\(\)\)/);
  assert.match(rulesSource, /isValidProxyNode\(incoming\(\)\)/);
  assert.match(rulesSource, /isValidChatMessage\(incoming\(\)\)/);
  assert.match(rulesSource, /isValidUserDirectoryEntry\(incoming\(\), uid\)/);
  assert.match(rulesSource, /isValidDmThread\(incoming\(\)\)/);
  assert.match(rulesSource, /isValidDmMessage\(incoming\(\)\)/);
  assert.match(rulesSource, /data\.text\.size\(\)\s*<=\s*400/);
  assert.match(rulesSource, /request\.time/);
});

test('rules restrict DM threads and messages strictly to participants', () => {
  assert.match(rulesSource, /match \/dmThreads\/\{threadId\}/);
  assert.match(rulesSource, /request\.auth\.uid in existing\(\)\.participants/);
  assert.match(rulesSource, /isDmParticipant\(threadId\)/);
});
