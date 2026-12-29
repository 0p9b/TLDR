// src/hooks/tldr-hook-input.js: TLDR_DEBUG=1 prints the payload's key names
// only, to stderr; without it, or on malformed JSON, nothing is printed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../lib/sandbox.mjs';

const MODULE = path.join(ROOT, 'src', 'hooks', 'tldr-hook-input.js');
const run = (stdin, env) => spawnSync(process.execPath, ['-e',
  `require(${JSON.stringify(MODULE)}).readInput((i) => process.stdout.write(JSON.stringify(i)))`,
], { input: stdin, encoding: 'utf8', env: { ...process.env, ...env } });

test('TLDR_DEBUG=1 prints key names, not values', () => {
  const r = run(JSON.stringify({ session_id: 'secret-chat-id', cwd: '/tmp/private', hook_event_name: 'SessionStart' }), { TLDR_DEBUG: '1' });
  assert.equal(r.status, 0);
  assert.equal(r.stderr.trim(), '[tldr] hook input keys: session_id, cwd, hook_event_name');
  assert.doesNotMatch(r.stderr, /secret-chat-id|\/tmp\/private/);
  assert.deepEqual(JSON.parse(r.stdout), { session_id: 'secret-chat-id', cwd: '/tmp/private', hook_event_name: 'SessionStart' });
});

test('without TLDR_DEBUG the hook prints nothing on stderr', () => {
  const env = { ...process.env };
  delete env.TLDR_DEBUG;
  const r = spawnSync(process.execPath, ['-e',
    `require(${JSON.stringify(MODULE)}).readInput((i) => process.stdout.write(JSON.stringify(i)))`,
  ], { input: JSON.stringify({ session_id: 'x' }), encoding: 'utf8', env });
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
});

test('malformed JSON stays silent even with TLDR_DEBUG=1', () => {
  const r = run('{not json', { TLDR_DEBUG: '1' });
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
  assert.equal(r.stdout, '{}');
});

test('empty object logs no keys', () => {
  const r = run('{}', { TLDR_DEBUG: '1' });
  assert.equal(r.stderr.trim(), '[tldr] hook input keys: (none)');
});

test('TLDR_DEBUG_FILE appends the key line to a file', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-debug-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'capture.log');
  const env = { ...process.env };
  delete env.TLDR_DEBUG;
  const runWith = (stdin) => spawnSync(process.execPath, ['-e',
    `require(${JSON.stringify(MODULE)}).readInput(() => {})`,
  ], { input: stdin, encoding: 'utf8', env: { ...env, TLDR_DEBUG_FILE: file } });
  runWith(JSON.stringify({ session_id: 'secret', hook_event_name: 'SessionStart' }));
  runWith(JSON.stringify({ conversation_id: 'other' }));
  runWith('{broken');
  assert.equal(fs.readFileSync(file, 'utf8'),
    '[tldr] hook input keys: session_id, hook_event_name\n[tldr] hook input keys: conversation_id\n');
});
