// `tldr doctor`: runs the installed hooks in a throwaway HOME and checks the
// installed files, without changing anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { INSTALLER, ROOT, sandbox } from '../lib/sandbox.mjs';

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

test('default off with a rules block fails; installed at off it passes', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  const off = { ...s.env, TLDR_DEFAULT_MODE: 'off' };
  const stale = spawnDoctor(s, off);
  assert.equal(stale.status, 1, stale.stdout + stale.stderr);
  assert.match(stale.stdout + stale.stderr, /Codex CLI\s+fail\s+rules file still turns TLDR on/);
  assert.match(stale.stdout, /hint: tldr config default off/);

  const inst = spawnSync(process.execPath, [INSTALLER, '--only', 'codex', '--no-color', '--non-interactive'],
    { env: off, cwd: s.home, encoding: 'utf8' });
  assert.equal(inst.status, 0, inst.stderr);
  assert.equal(s.exists('.codex/AGENTS.md'), false);
  const r = spawnDoctor(s, off);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Codex CLI\s+pass\s+hook ran, off by default/);
});

test('rules block at another level than the default fails', (t) => {
  const s = sandbox(t);
  assert.equal(s.install('--only', 'codex', '--no-color').status, 0);
  const r = spawnDoctor(s, { ...s.env, TLDR_DEFAULT_MODE: 'full' });
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /Codex CLI\s+fail\s+rules file is not at full/);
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

const installEnv = (s, args, env) =>
  spawnSync(process.execPath, [INSTALLER, ...args, '--no-color', '--non-interactive'], { env, cwd: s.home, encoding: 'utf8' });

test('Pi extension and opencode plugin run and pass; nothing changes', (t) => {
  const s = sandbox(t);
  s.stub('pi', 'exit 0');
  s.stub('opencode', 'exit 0');
  assert.equal(s.install('--only', 'pi', '--no-color').status, 0);
  assert.equal(s.install('--only', 'opencode', '--no-color').status, 0);
  const before = s.snapshot();
  const ext = s.p('.pi', 'agent', 'extensions', 'tldr', 'index.js');
  const mtime = fs.statSync(ext).mtimeMs;
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Pi Coding Agent\s+pass\s+extension ran: TLDR MODE ACTIVE — level: ultra/);
  assert.match(r.stdout, /opencode\s+pass\s+plugin \(v1\) ran: TLDR MODE ACTIVE — level: ultra/);
  assert.match(r.stdout, /0 failed, 0 not executed/);
  assert.deepEqual(s.snapshot(), before);
  assert.equal(fs.statSync(ext).mtimeMs, mtime);
});

test('broken Pi extension and opencode plugin fail with the reinstall hint', (t) => {
  const s = sandbox(t);
  s.stub('pi', 'exit 0');
  s.stub('opencode', 'exit 0');
  assert.equal(s.install('--only', 'pi', '--no-color').status, 0);
  assert.equal(s.install('--only', 'opencode', '--no-color').status, 0);
  s.write('.pi/agent/extensions/tldr/index.js', 'export default (\n');
  s.write('.config/opencode/plugins/tldr/plugin.js', "throw new Error('boom');\n");
  const r = spawnDoctor(s);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const out = r.stdout + r.stderr;
  assert.match(out, /Pi Coding Agent\s+fail\s+extension failed: exited 1/);
  assert.match(out, /opencode\s+fail\s+plugin \(v1\) failed: exited 1.*Error/);
  assert.match(out, /hint: tldr install --only pi --force/);
  assert.match(out, /hint: tldr install --only opencode --force/);
});

test('missing installed plugin file fails with the reinstall hint', (t) => {
  const s = sandbox(t);
  s.stub('opencode', 'exit 0');
  assert.equal(s.install('--only', 'opencode', '--no-color').status, 0);
  fs.rmSync(s.p('.config', 'opencode', 'plugins', 'tldr', 'plugin.js'));
  const r = spawnDoctor(s);
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /opencode\s+fail\s+files need an update/);
  assert.match(r.stdout + r.stderr, /hint: tldr install --only opencode --force/);
});

test('Pi extension and opencode plugin pass at default off on empty output', (t) => {
  const s = sandbox(t);
  s.stub('pi', 'exit 0');
  s.stub('opencode', 'exit 0');
  const off = { ...s.env, TLDR_DEFAULT_MODE: 'off' };
  assert.equal(installEnv(s, ['--only', 'pi'], off).status, 0);
  assert.equal(installEnv(s, ['--only', 'opencode'], off).status, 0);
  const r = spawnDoctor(s, off);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Pi Coding Agent\s+pass\s+extension ran, off by default/);
  assert.match(r.stdout, /opencode\s+pass\s+plugin \(v1\) ran, off by default/);
  assert.match(r.stdout, /2 passed, 0 failed/);
});

test('opencode v2 config runs the v2 plugin', (t) => {
  const s = sandbox(t);
  s.stub('opencode', 'exit 0');
  assert.equal(s.install('--only', 'opencode', '--no-color').status, 0);
  s.write('.config/opencode/opencode.json', '{"plugins":["x"]}\n');
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /opencode\s+pass\s+plugin \(v2\) ran: TLDR MODE ACTIVE — level: ultra/);
});

test('Claude plugin hooks run from the plugin path', (t) => {
  const s = sandbox(t);
  const plugin = s.p('.claude-plugin');
  fs.cpSync(path.join(ROOT, 'src', 'hooks'), path.join(plugin, 'src', 'hooks'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'skills', 'tldr'), path.join(plugin, 'skills', 'tldr'), { recursive: true });
  s.stub('claude', `case "$*" in *"plugin list"*) echo '[{"id":"tldr@tldr","scope":"user","enabled":true,"version":"x","installPath":"${plugin}"}]';; esac`);
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Claude Code\s+pass\s+plugin hook ran: TLDR MODE ACTIVE — level: ultra/);
  fs.rmSync(path.join(plugin, 'src', 'hooks', 'tldr-activate.js'));
  const broken = spawnDoctor(s);
  assert.equal(broken.status, 1, broken.stdout + broken.stderr);
  assert.match(broken.stdout + broken.stderr, /Claude Code\s+fail\s+plugin hook missing/);
});

test('skill-only install (Windsurf) passes with its skill file and fails without it', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'mkdir -p "$HOME/.agents/skills/tldr" && echo x > "$HOME/.agents/skills/tldr/SKILL.md"');
  assert.equal(s.install('--only', 'windsurf', '--no-color').status, 0);
  const ok = spawnDoctor(s);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /Windsurf\s+pass\s+skill file present/);
  assert.doesNotMatch(ok.stdout, /OpenHands/);
  fs.rmSync(s.p('.agents', 'skills', 'tldr', 'SKILL.md'));
  const r = spawnDoctor(s);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /Windsurf\s+fail\s+recorded, but its files are gone/);
  assert.match(r.stdout + r.stderr, /hint: tldr install --only windsurf/);
});

test('Aider Desk skill is checked in ~/.aider-desk/skills', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'mkdir -p "$HOME/.aider-desk/skills/tldr" && echo x > "$HOME/.aider-desk/skills/tldr/SKILL.md"');
  assert.equal(s.install('--only', 'aider-desk', '--no-color').status, 0);
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Aider Desk\s+pass\s+skill file present/);
});

test('Replit skill-only install passes without a global skill path', (t) => {
  const s = sandbox(t);
  s.stub('npx', 'exit 0');
  assert.equal(s.install('--only', 'replit', '--no-color').status, 0);
  const r = spawnDoctor(s);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Replit Agent\s+pass\s+files up to date/);
});
