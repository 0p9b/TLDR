// Acceptance tests for skill-only agent status and doctor checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { INSTALLER, sandbox } from '../lib/sandbox.mjs';

const runCli = (s, args, env = s.env) =>
  spawnSync(process.execPath, [INSTALLER, ...args, '--no-color'], { env, cwd: s.home, encoding: 'utf8' });

test('Windsurf install passes doctor/status and does not falsely report OpenHands', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'mkdir -p "$HOME/.agents/skills/tldr" && echo x > "$HOME/.agents/skills/tldr/SKILL.md"');
  assert.equal(s.install('--only', 'windsurf', '--no-color').status, 0);

  const before = s.snapshot();
  const doc = runCli(s, ['doctor']);
  assert.equal(doc.status, 0, doc.stdout + doc.stderr);
  assert.match(doc.stdout, /Windsurf\s+pass\s+skill file present/);
  assert.doesNotMatch(doc.stdout, /OpenHands/);
  assert.match(doc.stdout, /1 passed, 0 failed, 0 not executed/);
  assert.deepEqual(s.snapshot(), before);

  const st = runCli(s, ['status']);
  assert.equal(st.status, 0, st.stdout + st.stderr);
  assert.match(st.stdout, /Windsurf\s+up to date/);
  assert.doesNotMatch(st.stdout, /OpenHands\s+up to date/);

  fs.rmSync(s.p('.agents', 'skills', 'tldr', 'SKILL.md'));
  const gone = runCli(s, ['doctor']);
  assert.equal(gone.status, 1, gone.stdout + gone.stderr);
  assert.match(gone.stdout + gone.stderr, /Windsurf\s+fail\s+recorded, but its files are gone/);
  assert.match(gone.stdout + gone.stderr, /hint: tldr install --only windsurf/);

  const stGone = runCli(s, ['status']);
  assert.match(stGone.stdout, /Windsurf\s+recorded, but its files are gone/);
});

test('OpenHands install passes doctor and does not falsely report Windsurf', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'mkdir -p "$HOME/.agents/skills/tldr" && echo x > "$HOME/.agents/skills/tldr/SKILL.md"');
  assert.equal(s.install('--only', 'openhands', '--no-color').status, 0);

  const doc = runCli(s, ['doctor']);
  assert.equal(doc.status, 0, doc.stdout + doc.stderr);
  assert.match(doc.stdout, /OpenHands\s+pass\s+skill file present/);
  assert.doesNotMatch(doc.stdout, /Windsurf/);
  assert.match(doc.stdout, /1 passed, 0 failed, 0 not executed/);
});

test('Aider Desk checks ~/.aider-desk/skills/tldr/SKILL.md', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'mkdir -p "$HOME/.aider-desk/skills/tldr" && echo x > "$HOME/.aider-desk/skills/tldr/SKILL.md"');
  assert.equal(s.install('--only', 'aider-desk', '--no-color').status, 0);

  const ok = runCli(s, ['doctor']);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /Aider Desk\s+pass\s+skill file present/);

  fs.rmSync(s.p('.aider-desk', 'skills', 'tldr', 'SKILL.md'));
  const gone = runCli(s, ['doctor']);
  assert.equal(gone.status, 1, gone.stdout + gone.stderr);
  assert.match(gone.stdout + gone.stderr, /Aider Desk\s+fail\s+recorded, but its files are gone/);
});

test('Replit (project-only skill) stays installed in status and passes doctor', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'exit 0');
  assert.equal(s.install('--only', 'replit', '--no-color').status, 0);

  const st = runCli(s, ['status']);
  assert.equal(st.status, 0, st.stdout + st.stderr);
  assert.match(st.stdout, /Replit Agent\s+up to date/);

  const doc = runCli(s, ['doctor']);
  assert.equal(doc.status, 0, doc.stdout + doc.stderr);
  assert.match(doc.stdout, /Replit Agent\s+pass\s+files up to date/);
});

test('Goose native install in shared ~/.agents/skills does not report Windsurf or OpenHands', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'goose', '--no-color').status, 0);

  const doc = runCli(s, ['doctor']);
  assert.equal(doc.status, 0, doc.stdout + doc.stderr);
  assert.match(doc.stdout, /Block Goose\s+pass/);
  assert.doesNotMatch(doc.stdout, /Windsurf|OpenHands/);

  const st = runCli(s, ['status']);
  assert.match(st.stdout, /Block Goose\s+up to date/);
  assert.doesNotMatch(st.stdout, /Windsurf|OpenHands/);
});

test('unrecorded ~/.agents/skills/tldr/SKILL.md does not report skill-only agents as installed', (t) => {
  const s = sandbox(t);
  s.write('.agents/skills/tldr/SKILL.md', 'x\n');

  const doc = runCli(s, ['doctor']);
  assert.equal(doc.status, 0, doc.stdout + doc.stderr);
  assert.match(doc.stdout, /not installed for any agent/);

  const st = runCli(s, ['status']);
  assert.match(st.stdout, /not installed for any agent/);
});
