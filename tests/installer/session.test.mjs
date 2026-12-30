// tldr-session.js: where each chat's level is kept, and the status line scripts
// that read the same files. What a conversation looks like is in
// conversation.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/sandbox.mjs';

const require = createRequire(import.meta.url);
const { createSession, SESSIONS_DIR } = require('../../src/hooks/tldr-session.js');
const { OFF_NOTE } = require('../../src/hooks/tldr-ruleset.js');
process.env.TLDR_DEFAULT_MODE = 'full';

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-ses-'));
  t.after(() => { fs.chmodSync(dir, 0o700); fs.rmSync(dir, { recursive: true, force: true }); });
  return dir;
}
const files = (dir) => fs.readdirSync(path.join(dir, SESSIONS_DIR));

test('an id that could be a path is hashed', (t) => {
  const dir = folder(t);
  const session = createSession({ dir });
  for (const id of ['../../evil', '/etc/passwd', 'a/b', '..', 'x'.repeat(65)]) {
    session.prompt({ sessionId: id, text: '/tldr ultra' });
    assert.equal(createSession({ dir }).current({ sessionId: id }), 'ultra');
  }
  assert.equal(files(dir).length, 5);
  for (const f of files(dir)) assert.match(f, /^[0-9a-f]{64}$/);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.tldr-active', SESSIONS_DIR]);
});

test('a symlink in place of a chat file is neither read nor written', (t) => {
  const dir = folder(t);
  const target = path.join(dir, 'target');
  fs.writeFileSync(target, 'ultra');
  fs.mkdirSync(path.join(dir, SESSIONS_DIR));
  fs.symlinkSync(target, path.join(dir, SESSIONS_DIR, 'one'));
  assert.equal(createSession({ dir }).current({ sessionId: 'one' }), 'off');
  createSession({ dir }).prompt({ sessionId: 'one', text: '/tldr lite' });
  assert.equal(fs.readFileSync(target, 'utf8'), 'ultra');
});

test('chats not used for 30 days are forgotten, and nothing else in there', (t) => {
  const dir = folder(t);
  const day = 24 * 60 * 60 * 1000;
  createSession({ dir }).start({ sessionId: 'old', source: 'startup' });
  const later = createSession({ dir, now: () => Date.now() + 29 * day });
  later.start({ sessionId: 'new', source: 'startup' });
  assert.deepEqual(files(dir).sort(), ['new', 'old']);
  fs.mkdirSync(path.join(dir, SESSIONS_DIR, 'folder'));
  createSession({ dir, now: () => Date.now() + 31 * day }).start({ sessionId: 'now', source: 'startup' });
  assert.deepEqual(files(dir).sort(), ['folder', 'now']);
});

test('a folder that cannot be written still gives a working chat', { skip: process.platform === 'win32' || process.getuid() === 0 }, (t) => {
  const dir = folder(t);
  fs.chmodSync(dir, 0o500);
  const session = createSession({ dir });
  assert.match(session.start({ sessionId: 'one', source: 'startup' }), /level: full/);
  session.prompt({ sessionId: 'one', text: '/tldr ultra' });
  assert.equal(session.current({ sessionId: 'one' }), 'ultra');
});

test('agents that send no session id share the last-used level', (t) => {
  const dir = folder(t);
  createSession({ dir }).prompt({ text: '/tldr ultra' });
  assert.equal(createSession({ dir }).current(), 'ultra');
  assert.ok(!fs.existsSync(path.join(dir, SESSIONS_DIR)));
});

test('a resumed chat that was off is told so; a system prompt is corrected only if it has the rules', (t) => {
  const session = createSession({ dir: folder(t) });
  session.start({ sessionId: 'active', source: 'startup' });
  assert.match(session.system({ sessionId: 'active', systemPrompt: 'x\nTLDR MODE ACTIVE — level: full\ny' }), /^TLDR MODE ACTIVE \(full\)\./);
  session.prompt({ sessionId: 'one', text: 'stop tldr' });
  assert.equal(session.start({ sessionId: 'one', source: 'resume' }), OFF_NOTE);
  assert.equal(session.system({ sessionId: 'one', systemPrompt: 'plain' }), '');
  assert.equal(session.system({ sessionId: 'one', systemPrompt: 'x\nTLDR MODE ACTIVE — level: full\ny' }), OFF_NOTE);
});

test('a chat started by another chat takes its level', (t) => {
  const session = createSession({ dir: folder(t) });
  session.prompt({ sessionId: 'parent', text: '/tldr ultra' });
  session.prompt({ sessionId: 'other', text: '/tldr lite' });
  session.adopt({ sessionId: 'child', from: 'parent' });
  assert.equal(session.current({ sessionId: 'child' }), 'ultra');
});

test('the badge shows the level of its own chat', { skip: process.platform === 'win32' }, (t) => {
  const dir = folder(t);
  const session = createSession({ dir });
  session.prompt({ sessionId: 'quiet', text: 'stop tldr' });
  session.prompt({ sessionId: 'short', text: '/tldr lite' });
  session.prompt({ sessionId: 'last', text: '/tldr ultra' });
  const badge = (input) => spawnSync('bash', [path.join(ROOT, 'src', 'hooks', 'tldr-statusline.sh')], {
    input, env: { PATH: process.env.PATH, HOME: dir, CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8',
  }).stdout;
  assert.match(badge('{"session_id":"short","model":{}}'), /\[TLDR:LITE\]/);
  assert.equal(badge('{"session_id":"quiet"}'), '');
  for (const input of ['{"session_id":"../last"}', '{"session_id":"unknown"}', '', 'not json']) {
    assert.match(badge(input), /\[TLDR:ULTRA\]/, `falls back to the last-used level for ${input}`);
  }
});
