// opencode native install — fresh install, idempotency, uninstall, plugin smoke.
//
// Detection of opencode is gated behind `command -v opencode`, so to run on a
// CI box without opencode installed we prepend a tmpdir with a no-op `opencode`
// shim to PATH. The installer's per-provider dispatch only checks PATH; it
// never invokes the binary itself.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { sandbox } from '../lib/sandbox.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const INSTALLER = path.join(REPO_ROOT, 'bin', 'install.js');
const requireCjs = createRequire(import.meta.url);
const SETTINGS = requireCjs(path.join(REPO_ROOT, 'bin', 'lib', 'settings.js'));

const IS_WIN = process.platform === 'win32';

function freshTmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-opencode-'));
}

// Make a throwaway `opencode` binary on PATH so detectMatch('command:opencode')
// returns true. The shim never executes — installer only checks PATH presence.
function shimOpencode() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-shim-'));
  if (IS_WIN) {
    fs.writeFileSync(path.join(dir, 'opencode.cmd'), '@echo off\r\n');
  } else {
    const f = path.join(dir, 'opencode');
    fs.writeFileSync(f, '#!/bin/sh\nexit 0\n');
    fs.chmodSync(f, 0o755);
  }
  return dir;
}

// Spawn the absolute node (process.execPath), never bare 'node': ocEnv strips
// claude/gemini from PATH and on boxes where node is colocated with them (e.g.
// ~/.local/bin) that would also drop node, making a bare 'node' spawn die
// ENOENT. process.execPath is immune to PATH mangling.
function runInstaller(args, env) {
  return spawnSync(process.execPath, [INSTALLER, ...args, '--non-interactive'], {
    env, encoding: 'utf8',
  });
}

// A PATH stripped of the dirs that contain the named binaries.
function pathWithout(binNames) {
  const sep = IS_WIN ? ';' : ':';
  const exts = IS_WIN ? ['.exe', '.cmd', '.bat', ''] : [''];
  const want = new Set(binNames);
  return (process.env.PATH || '')
    .split(sep)
    .filter(dir => {
      if (!dir) return false;
      for (const b of want) for (const ext of exts) {
        try { if (fs.existsSync(path.join(dir, b + ext))) return false; } catch (_) {}
      }
      return true;
    })
    .join(sep);
}

// SAFETY: sandbox every config root a full `--uninstall` resolves. The opencode
// artifacts live under XDG_CONFIG_HOME=xdg (the throwaway we assert on), but a
// full uninstall ALSO strips native providers via HOME (~/.codex, ~/.grok,
// ~/.pi/agent, ~/.gemini/config), hermes via HERMES_HOME, openclaw via
// OPENCLAW_WORKSPACE, and the claude hooks/settings via CLAUDE_CONFIG_DIR — so
// those roots are redirected under SANDBOX_HOME, and claude/gemini are stripped
// from PATH so their plugin/extension uninstall never runs against the real
// machine. The opencode shim stays on PATH so install detection still fires.
const SANDBOX_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-opencode-sandbox-'));
function ocEnv(xdg, shimDir) {
  return {
    ...process.env,
    HOME: SANDBOX_HOME,
    XDG_CONFIG_HOME: xdg,
    HERMES_HOME: path.join(SANDBOX_HOME, '.hermes'),
    OPENCLAW_WORKSPACE: path.join(SANDBOX_HOME, '.openclaw', 'workspace'),
    CLAUDE_CONFIG_DIR: path.join(SANDBOX_HOME, '.claude'),
    PATH: shimDir + (IS_WIN ? ';' : ':') + pathWithout(['claude', 'gemini']),
    NO_COLOR: '1',
  };
}

// ── 1. Fresh install populates expected files ────────────────────────────
test('opencode fresh install drops plugin, commands, agents, skills, AGENTS.md, opencode.json', () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const r = runInstaller(['--only', 'opencode'], ocEnv(xdg, shimDir));
    assert.notEqual(r.status, 2, `argv error: ${r.stderr}`);

    const ocDir = path.join(xdg, 'opencode');
    assert.ok(fs.existsSync(path.join(ocDir, 'plugins', 'tldr', 'plugin.js')), 'plugin.js missing');
    assert.ok(fs.existsSync(path.join(ocDir, 'plugins', 'tldr', 'package.json')), 'plugin package.json missing');
    assert.ok(fs.existsSync(path.join(ocDir, 'plugins', 'tldr', 'tldr-config.cjs')), 'tldr-config.cjs sibling missing');

    for (const f of ['tldr.md']) {
      assert.ok(fs.existsSync(path.join(ocDir, 'commands', f)), `command ${f} missing`);
    }
    for (const name of ['tldr']) {
      assert.ok(fs.existsSync(path.join(ocDir, 'skills', name, 'SKILL.md')), `skill ${name}/SKILL.md missing`);
    }
    assert.ok(fs.existsSync(path.join(ocDir, 'AGENTS.md')), 'AGENTS.md missing');
    const agentsBody = fs.readFileSync(path.join(ocDir, 'AGENTS.md'), 'utf8');
    assert.match(agentsBody, /TLDR MODE ACTIVE — level: full/);
    // Block must be wrapped in begin/end markers so uninstall can isolate it
    // from user-authored content above and below.
    assert.match(agentsBody, /<!-- tldr-begin -->/);
    assert.match(agentsBody, /<!-- tldr-end -->/);

    const cfgPath = path.join(ocDir, 'opencode.json');
    assert.ok(fs.existsSync(cfgPath), 'opencode.json missing');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.ok(Array.isArray(cfg.plugin), 'opencode.json missing plugin array');
    assert.ok(cfg.plugin.includes('./plugins/tldr/plugin.js'), 'plugin entry missing');
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── 2. Idempotency: install twice, plugin array stays length 1 ───────────
test('opencode idempotent install does not duplicate plugin entries', () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const env = ocEnv(xdg, shimDir);
    const r1 = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r1.status, 2);
    const r2 = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r2.status, 2);

    const cfg = JSON.parse(fs.readFileSync(path.join(xdg, 'opencode', 'opencode.json'), 'utf8'));
    const matches = cfg.plugin.filter(p => p === './plugins/tldr/plugin.js');
    assert.equal(matches.length, 1, `expected 1 plugin entry, got ${matches.length}`);

    // AGENTS.md should not have the ruleset duplicated either.
    const agentsMd = fs.readFileSync(path.join(xdg, 'opencode', 'AGENTS.md'), 'utf8');
    const sentinelCount = (agentsMd.match(/TLDR MODE ACTIVE — level: full/g) || []).length;
    assert.equal(sentinelCount, 1, `expected 1 sentinel, got ${sentinelCount}`);
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── 2b. Plugin payload not overwritten on re-install (without --force) ────
test('opencode re-install preserves user edits to plugin.js without --force', () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const env = ocEnv(xdg, shimDir);
    const r1 = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r1.status, 2);

    const pluginPath = path.join(xdg, 'opencode', 'plugins', 'tldr', 'plugin.js');
    const tweak = '\n// USER-TWEAK-DO-NOT-OVERWRITE\n';
    fs.appendFileSync(pluginPath, tweak);
    const beforeBytes = fs.readFileSync(pluginPath, 'utf8');

    const r2 = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r2.status, 2);

    const afterBytes = fs.readFileSync(pluginPath, 'utf8');
    assert.equal(afterBytes, beforeBytes, 'second install should not overwrite plugin.js without --force');
    assert.match(afterBytes, /USER-TWEAK-DO-NOT-OVERWRITE/);

    // With --force, the file should be replaced (no tweak afterward).
    const r3 = runInstaller(['--only', 'opencode', '--force'], env);
    assert.notEqual(r3.status, 2);
    const forced = fs.readFileSync(pluginPath, 'utf8');
    assert.doesNotMatch(forced, /USER-TWEAK-DO-NOT-OVERWRITE/, '--force should overwrite plugin.js');
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── 2c. AGENTS.md fence preserves user content above and below ───────────
test('opencode uninstall strips fenced AGENTS.md block, preserving user prefix and suffix', () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const env = ocEnv(xdg, shimDir);
    const r1 = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r1.status, 2);

    const agentsMd = path.join(xdg, 'opencode', 'AGENTS.md');
    const installed = fs.readFileSync(agentsMd, 'utf8');
    // Sandwich the TLDR block between user prefix and suffix.
    const userPrefix = '# my project\n\nuse 2-space indent.\n\n';
    const userSuffix = '\n## extra\n\nkeep PRs small.\n';
    fs.writeFileSync(agentsMd, userPrefix + installed.trimEnd() + '\n' + userSuffix);

    const r2 = runInstaller(['--uninstall'], env);
    assert.notEqual(r2.status, 2);

    const after = fs.readFileSync(agentsMd, 'utf8');
    assert.doesNotMatch(after, /<!-- tldr-begin -->/, 'TLDR block should be stripped');
    assert.doesNotMatch(after, /<!-- tldr-end -->/, 'TLDR end marker should be stripped');
    assert.doesNotMatch(after, /TLDR MODE ACTIVE — level: full/, 'TLDR body should be stripped');
    assert.match(after, /# my project/, 'user prefix should survive');
    assert.match(after, /use 2-space indent/, 'user prefix body should survive');
    assert.match(after, /## extra/, 'user suffix should survive');
    assert.match(after, /keep PRs small/, 'user suffix body should survive');
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── 3. Tolerates JSONC opencode.json (#249-class regression guard) ───────
test('opencode install tolerates JSONC opencode.json (comments + trailing commas)', () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const ocDir = path.join(xdg, 'opencode');
    fs.mkdirSync(ocDir, { recursive: true });
    fs.writeFileSync(path.join(ocDir, 'opencode.json'),
      `// hand-written
{
  /* user prefs */
  "model": "anthropic/claude-sonnet-4-5",
  "theme": "dark",
}
`);

    const env = ocEnv(xdg, shimDir);
    const r = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r.status, 2);

    const text = fs.readFileSync(path.join(ocDir, 'opencode.json'), 'utf8');
    assert.ok(text.includes('/* user prefs */'), 'user comment dropped');
    const cfg = JSON.parse(createRequire(import.meta.url)('../../bin/lib/settings').stripJsonComments(text));
    assert.equal(cfg.model, 'anthropic/claude-sonnet-4-5', 'user model setting wiped');
    assert.equal(cfg.theme, 'dark', 'user theme setting wiped');
    assert.ok(cfg.plugin.includes('./plugins/tldr/plugin.js'), 'plugin entry missing');
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── 4. Uninstall removes opencode artifacts and prunes config ────────────
test('opencode uninstall removes plugin dir, command/agent/skill files, prunes opencode.json', () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const env = ocEnv(xdg, shimDir);
    const r1 = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r1.status, 2);

    const r2 = runInstaller(['--uninstall'], env);
    assert.notEqual(r2.status, 2);

    const ocDir = path.join(xdg, 'opencode');
    assert.equal(fs.existsSync(path.join(ocDir, 'plugins', 'tldr')), false, 'plugin dir survived');
    assert.equal(fs.existsSync(path.join(ocDir, 'commands', 'tldr.md')), false, 'tldr.md command survived');
    assert.equal(fs.existsSync(path.join(ocDir, 'skills', 'tldr')), false, 'TLDR skill dir survived');
    assert.equal(fs.existsSync(path.join(ocDir, 'AGENTS.md')), false, 'AGENTS.md (we wrote it) survived');

    if (fs.existsSync(path.join(ocDir, 'opencode.json'))) {
      const cfg = JSON.parse(fs.readFileSync(path.join(ocDir, 'opencode.json'), 'utf8'));
      const stillHasPlugin = Array.isArray(cfg.plugin) && cfg.plugin.includes('./plugins/tldr/plugin.js');
      assert.equal(stillHasPlugin, false, 'plugin entry survived in opencode.json');
    }
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── 5. Plugin smoke: load installed plugin.js, fire fake hooks ────────────
test('opencode plugin handles /tldr ultra and stop tldr via chat.message + system.transform', async () => {
  const xdg = freshTmpDir();
  const shimDir = shimOpencode();
  try {
    const env = ocEnv(xdg, shimDir);
    const r = runInstaller(['--only', 'opencode'], env);
    assert.notEqual(r.status, 2);

    const pluginPath = path.join(xdg, 'opencode', 'plugins', 'tldr', 'plugin.js');
    const flagPath = path.join(xdg, 'opencode', '.tldr-active');

    // Set XDG_CONFIG_HOME for the plugin so flagPath resolves to our temp dir.
    process.env.XDG_CONFIG_HOME = xdg;

    const mod = await import(pathToFileURL(pluginPath).href);
    const factory = mod.default || mod.TldrPlugin;
    const handlers = await factory({});

    // Factory-time write covers the one-shot `opencode run` race: the flag
    // is asserted before any event dispatch is wired.
    assert.equal(fs.readFileSync(flagPath, 'utf8'), 'full', 'factory-time flag write missing');

    // Slash command activates ultra (chat.message carries message parts).
    await handlers['chat.message']({}, { parts: [{ type: 'text', text: '/tldr ultra' }] });
    assert.equal(fs.readFileSync(flagPath, 'utf8'), 'ultra');

    // Reinforcement is injected into the outgoing system prompt.
    const out1 = { system: [] };
    await handlers['experimental.chat.system.transform']({}, out1);
    assert.equal(out1.system.length, 1, 'expected reinforcement in system prompt');
    assert.match(out1.system[0], /^TLDR MODE ACTIVE — level: ultra/);

    // Expanded command template: the TUI replaces "/tldr <level>" with the
    // command body before chat.message fires. The level must be recovered
    // even though the body itself contains "stop tldr" / "normal mode".
    const template = fs.readFileSync(
      path.join(REPO_ROOT, 'src', 'plugins', 'tldr-opencode', 'commands', 'tldr.md'), 'utf8')
      .replace(/^---[\s\S]*?---\n/, '')
      .replace('$ARGUMENTS', 'lite');
    await handlers['chat.message']({}, { parts: [{ type: 'text', text: template }] });
    assert.equal(fs.readFileSync(flagPath, 'utf8'), 'lite', 'template level not recovered');

    // Natural-language deactivation removes flag.
    await handlers['chat.message']({}, { parts: [{ type: 'text', text: 'stop tldr please' }] });
    assert.equal(fs.existsSync(flagPath), false, 'flag should be deleted after deactivation');

    // No reinforcement when flag absent.
    const out2 = { system: [] };
    await handlers['experimental.chat.system.transform']({}, out2);
    assert.equal(out2.system.length, 0, 'no reinforcement when flag absent');

    // session.created is dispatched through the single `event` handler.
    await handlers.event({ event: { type: 'session.created' } });
    assert.equal(fs.readFileSync(flagPath, 'utf8'), 'full');
  } finally {
    fs.rmSync(xdg, { recursive: true, force: true });
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
});

// ── opencode v2: plugin folders load by themselves ───────────────────────
test('a v2 opencode config gets no plugin entry, and loses the one v1 needed', (t) => {
  const box = sandbox(t);
  const file = '.config/opencode/opencode.json';
  const read = () => JSON.parse(fs.readFileSync(box.p(file), 'utf8'));
  box.write(file, JSON.stringify({ plugins: ['mine'], plugin: ['/other', './plugins/tldr/plugin.js'] }));

  const before = box.install('--only', 'opencode');
  assert.equal(before.status, 0, before.stdout + before.stderr);
  assert.deepEqual(read(), { plugins: ['mine'], plugin: ['/other'] });
  for (const f of ['plugin.js', 'index.js', 'chats.js', 'package.json']) {
    assert.ok(fs.existsSync(box.p('.config/opencode/plugins/tldr', f)), f);
  }
  assert.match(box.install('status').stdout, /opencode +up to date\n/);

  box.write(file, JSON.stringify({ plugins: ['mine'], plugin: ['./plugins/tldr/plugin.js'] }));
  assert.doesNotMatch(box.install('status').stdout, /opencode +up to date\n/, 'a leftover entry is worth an update');
});
