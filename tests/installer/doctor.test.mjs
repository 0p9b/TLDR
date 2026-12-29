// `tldr doctor`: runs the installed hooks in a throwaway HOME and checks the
// installed files, without changing anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { INSTALLER, sandbox } from '../lib/sandbox.mjs';

function spawnDoctor(s, env = s.env) {
  return spawnSync(process.execPath, [INSTALLER, 'doctor', '--no-color'], { env, cwd: s.home, encoding: 'utf8' });
}

test('healthy Codex install passes and changes nothing', (t) => {
  const s = sandbox(t);
  const inst = s.install('--only', 'codex', '--no-color');
  assert.equal(inst.status, 0, inst.stderr);
  const before = s.snapshot();
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Codex CLI\s+pass\s+hook ran: TLDR MODE ACTIVE — level: ultra/);
  assert.match(r.stdout, /1 passed, 0 failed/);
  assert.deepEqual(s.snapshot(), before);
});

test('hook script deleted fails with the Codex hint', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  fs.rmSync(s.p('.codex', 'hooks', 'tldr', 'tldr-activate.js'));
  const r = spawnDoctor(s);
  assert.equal(r.status, 1);
  const out = r.stdout + r.stderr;
  assert.match(out, /Codex CLI\s+fail\s+hook script missing/);
  assert.match(out, /run \/hooks in Codex/);
  assert.match(out, /tldr install --only codex/);
});

test('hook command removed from config fails with the Codex hint', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  s.write('.codex/hooks.json', '{}\n');
  const r = spawnDoctor(s);
  assert.equal(r.status, 1);
  const out = r.stdout + r.stderr;
  assert.match(out, /Codex CLI\s+fail\s+no TLDR activate hook/);
  assert.match(out, /run \/hooks in Codex/);
});

test('default off passes as off by default', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  const r = spawnDoctor(s, { ...s.env, TLDR_DEFAULT_MODE: 'off' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Codex CLI\s+pass\s+hook ran, off by default/);
});

test('a JSON-envelope agent (Cursor) passes', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'cursor', '--no-color').status, 0);
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Cursor\s+pass\s+hook ran: TLDR MODE ACTIVE — level: ultra/);
});

test('nothing installed says so and exits 0', (t) => {
  const s = sandbox(t);
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /not installed for any agent/);
});
