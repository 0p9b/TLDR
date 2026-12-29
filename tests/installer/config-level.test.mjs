// Default level in `status` and `tldr config default`, in a throwaway HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { INSTALLER, ROOT, sandbox } from '../lib/sandbox.mjs';

const require = createRequire(import.meta.url);

function run(env, cwd, ...args) {
  return spawnSync(process.execPath, [INSTALLER, ...args], { env, cwd, encoding: 'utf8' });
}

test('status shows the built-in default when nothing is configured', (t) => {
  const s = sandbox(t);
  const r = run(s.env, s.home, 'status');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /default level: ultra \(built-in\)/);
});

test('status names the env var, user file and nearest project file', (t) => {
  const s = sandbox(t);
  const env = { ...s.env, TLDR_DEFAULT_MODE: 'full' };
  assert.match(run(env, s.home, 'status').stdout, /default level: full \(from TLDR_DEFAULT_MODE\)/);

  const user = s.p('.config', 'tldr', 'config.json');
  s.write('.config/tldr/config.json', '{ "defaultMode": "lite" }');
  const fromUser = run(s.env, s.home, 'status');
  assert.match(fromUser.stdout, /default level: lite/);
  assert.ok(fromUser.stdout.includes(user), fromUser.stdout);

  const project = s.p('proj', 'sub');
  fs.mkdirSync(project, { recursive: true });
  s.write('proj/.tldr.json', '{ "defaultMode": "full" }');
  const fromProject = run(s.env, project, 'status');
  assert.match(fromProject.stdout, /default level: full/);
  assert.ok(fromProject.stdout.includes(s.p('proj', '.tldr.json')), fromProject.stdout);
});

test('a malformed project file falls through to the next valid setting', (t) => {
  const s = sandbox(t);
  s.write('.tldr/config.json', '{ not json');
  s.write('.tldr.json', '{ "defaultMode": "full" }');
  assert.match(run(s.env, s.home, 'status').stdout, /default level: full/);
});

test('status notes that bare /tldr uses ultra when the default is off', (t) => {
  const s = sandbox(t);
  s.write('.config/tldr/config.json', '{ "defaultMode": "off" }');
  const r = run(s.env, s.home, 'status');
  assert.match(r.stdout, /default level: off/);
  assert.match(r.stdout, /bare \/tldr uses ultra/);
});

test('config default writes the user file and keeps other keys', (t) => {
  const s = sandbox(t);
  s.write('.config/tldr/config.json', '{ "defaultMode": "lite", "note": "keep" }');
  const r = run(s.env, s.home, 'config', 'default', 'full');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /default level: full/);
  const saved = JSON.parse(s.read('.config/tldr/config.json'));
  assert.deepEqual(saved, { defaultMode: 'full', note: 'keep' });
  assert.match(run(s.env, s.home, 'status').stdout, /default level: full/);
});

test('config default rejects an unknown level and leaves the file alone', (t) => {
  const s = sandbox(t);
  s.write('.config/tldr/config.json', '{ "defaultMode": "lite" }');
  const r = run(s.env, s.home, 'config', 'default', 'shorter');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown level/);
  assert.equal(s.read('.config/tldr/config.json'), '{ "defaultMode": "lite" }');
});

test('config default leaves a broken config file untouched', (t) => {
  const s = sandbox(t);
  s.write('.config/tldr/config.json', '{ broken');
  const r = run(s.env, s.home, 'config', 'default', 'full');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not valid JSON/);
  assert.equal(s.read('.config/tldr/config.json'), '{ broken');
});

test('config default --dry-run changes nothing', (t) => {
  const s = sandbox(t);
  const r = run(s.env, s.home, 'config', 'default', 'full', '--dry-run');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /would write/);
  assert.equal(s.exists('.config/tldr/config.json'), false);
});

test('config default says when a higher-priority setting wins', (t) => {
  const s = sandbox(t);
  const r = run({ ...s.env, TLDR_DEFAULT_MODE: 'lite' }, s.home, 'config', 'default', 'full');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /default level: lite/);
  assert.match(r.stdout, /higher-priority setting overrides/);
});

test('config default off strips the TLDR block from installed rules files', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  s.write('.codex/AGENTS.md', `# mine\n${s.read('.codex/AGENTS.md')}`);
  const r = run(s.env, s.home, 'config', 'default', 'off');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(s.read('.codex/AGENTS.md').trim(), '# mine');
  assert.doesNotMatch(s.read('.codex/AGENTS.md'), /TLDR MODE/);
  assert.equal(run(s.env, s.home, 'doctor').status, 0);
});

test('config default full writes the full block; dry-run changes nothing', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  const dry = run(s.env, s.home, 'config', 'default', 'full', '--dry-run');
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /would write .*AGENTS\.md/);
  assert.match(s.read('.codex/AGENTS.md'), /TLDR MODE ACTIVE — level: ultra/);
  const r = run(s.env, s.home, 'config', 'default', 'full');
  assert.equal(r.status, 0, r.stderr);
  assert.match(s.read('.codex/AGENTS.md'), /TLDR MODE ACTIVE — level: full/);
  assert.equal(run(s.env, s.home, 'doctor').status, 0);
});

test('config default leaves a rules file with no install record alone', (t) => {
  const s = sandbox(t);
  s.write('.codex/AGENTS.md', 'no tldr here\n');
  const r = run(s.env, s.home, 'config', 'default', 'off');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(s.read('.codex/AGENTS.md'), 'no tldr here\n');
});

test('level.js loads without src/ next to it', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-detached-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const lib = path.join(dir, 'lib');
  fs.mkdirSync(lib);
  fs.copyFileSync(path.join(ROOT, 'bin/lib/level.js'), path.join(lib, 'level.js'));
  const out = spawnSync(process.execPath, ['-e',
    `const L = require(${JSON.stringify(path.join(lib, 'level.js'))}); process.stdout.write(JSON.stringify(L.effectiveDefault()))`], {
    env: { HOME: dir, PATH: process.env.PATH, NO_COLOR: '1' }, encoding: 'utf8',
  });
  assert.equal(out.status, 0, out.stderr);
  assert.deepEqual(JSON.parse(out.stdout), { mode: 'ultra', source: 'built-in' });
});
