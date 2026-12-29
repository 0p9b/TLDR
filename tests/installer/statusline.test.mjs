// tldr-statusline.sh picks the chat's own level file. Ids outside the raw
// pattern are stored under sha256(id) by tldr-session.js; the statusline must
// hash them the same way instead of falling back to .tldr-active.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT, sandbox } from '../lib/sandbox.mjs';

const SCRIPT = path.join(ROOT, 'src', 'hooks', 'tldr-statusline.sh');
const sha = (id) => crypto.createHash('sha256').update(id).digest('hex');
const badge = (s, input) => spawnSync('bash', [SCRIPT], { env: s.env, input, encoding: 'utf8' }).stdout;

test('statusline: raw session id reads its own file', (t) => {
  const s = sandbox(t);
  s.write('.claude/.tldr-active', 'full');
  s.write('.claude/.tldr-sessions/one', 'ultra');
  assert.match(badge(s, '{"session_id":"one"}'), /\[TLDR:ULTRA\]/);
});

test('statusline: a hashed session id reads its hashed file, not .tldr-active', (t) => {
  const s = sandbox(t);
  s.write('.claude/.tldr-active', 'full');
  const id = 'chat:abc/1';
  s.write(`.claude/.tldr-sessions/${sha(id)}`, 'lite');
  assert.match(badge(s, JSON.stringify({ session_id: id })), /\[TLDR:LITE\]/);
});

test('statusline: an id longer than 64 chars is hashed too', (t) => {
  const s = sandbox(t);
  s.write('.claude/.tldr-active', 'full');
  const id = 'a'.repeat(80);
  s.write(`.claude/.tldr-sessions/${sha(id)}`, 'ultra');
  assert.match(badge(s, JSON.stringify({ session_id: id })), /\[TLDR:ULTRA\]/);
});

test('statusline: unknown chat falls back to .tldr-active; off prints nothing', (t) => {
  const s = sandbox(t);
  s.write('.claude/.tldr-active', 'full');
  assert.match(badge(s, '{"session_id":"nope"}'), /\[TLDR\]/);
  s.write('.claude/.tldr-active', 'off');
  assert.equal(badge(s, '{"session_id":"nope"}'), '');
});
