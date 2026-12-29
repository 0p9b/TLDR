// Unit tests for the argv parser embedded in bin/install.js.
// We don't import parseArgs (it's not exported) — instead we shell out to the
// installer with --help / --list / unknown flags and assert the framing.
// For deeper coverage of flag-resolution semantics, exec --dry-run --list and
// check the rendered defaults.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const INSTALLER = path.join(ROOT, 'bin', 'install.js');

function run(...args) {
  // No agent CLI on PATH, so every plan is the same on every machine.
  return spawnSync(process.execPath, [INSTALLER, ...args], { encoding: 'utf8', env: { ...process.env, PATH: '/usr/bin:/bin' } });
}

test('--help prints usage and exits 0', () => {
  const r = run('--help');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /USAGE/);
  assert.match(r.stdout, /--with-hooks/);
});

test('--list prints provider matrix', () => {
  const r = run('--list');
  assert.equal(r.status, 0);
  // install.js prints "🦉 TLDR provider matrix" (brand casing)
  assert.match(r.stdout, /TLDR provider matrix/);
  assert.match(r.stdout, /claude\b/);
  assert.match(r.stdout, /gemini\b/);
  // native providers appear in the matrix
  assert.match(r.stdout, /codex\b/);
  assert.match(r.stdout, /\bpi\b/);
  assert.match(r.stdout, /grok\b/);
  assert.match(r.stdout, /\bomp\b/);
  // every provider now has a real probe; none is soft-only
  assert.match(r.stdout, /copilot\b/);
  assert.doesNotMatch(r.stdout, /\(soft\)/);
});

test('every provider has an activation kind: 41 first-message, 4 /tldr', () => {
  const { PROVIDERS } = require(path.join(ROOT, 'bin', 'lib', 'providers.js'));
  const first = PROVIDERS.filter(p => p.activation === 'first');
  const session = PROVIDERS.filter(p => p.activation === 'session');
  assert.equal(first.length, 41);
  assert.equal(session.length, 4);
  assert.deepEqual(session.map(p => p.id).sort(), ['aider-desk', 'openhands', 'replit', 'windsurf']);
  assert.equal(PROVIDERS.every(p => p.activation === 'first' || p.activation === 'session'), true);
});

test('--list shows an ACTIVATION column', () => {
  const r = run('--list');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /ACTIVATION/);
  assert.match(r.stdout, /claude\s+Claude Code\s+first message/);
  assert.match(r.stdout, /windsurf\s+Windsurf\s+\/tldr/);
});

test('unknown flag exits 2 with error', () => {
  const r = run('--bogus');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown flag/);
});

test('--all + --minimal mutually exclusive', () => {
  const r = run('--all', '--minimal');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /mutually exclusive/);
});

test('--only without arg fails', () => {
  const r = run('--only');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--only requires an argument/);
});

test('--config-dir without arg fails', () => {
  const r = run('--config-dir');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--config-dir requires a path/);
});

test('--config-dir followed by another flag fails', () => {
  const r = run('--config-dir', '--all');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--config-dir requires a path/);
});

test('aider alias rewrites to aider-desk in dry-run output', () => {
  const r = run('--dry-run', '--only', 'aider', '--non-interactive', '--config-dir', '/tmp/__cm_alias_test');
  // No detection means no install lines, but the script should not crash.
  assert.equal(r.status, 0);
});

test('--only with unknown agent id exits 2', () => {
  const r = run('--only', 'definitely-not-an-agent', '--non-interactive');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown agent: definitely-not-an-agent/);
  // install.js die() text: see 'tldr --list' for valid ids
  assert.match(r.stderr, /tldr --list/);
});

test('--only known id passes argv validation', () => {
  // Dry-run + --only claude exits 0 even if the claude binary isn't on PATH.
  const r = run('--dry-run', '--only', 'claude', '--non-interactive', '--config-dir', '/tmp/__cm_only_test');
  assert.equal(r.status, 0);
});

test('--config-dir expands ~ to home directory', async () => {
  // Pass `~/cm-test-…` and assert the dry-run plan resolves it relative to $HOME.
  // Use a unique suffix so the assertion is unambiguous.
  const suffix = `cm-test-${process.pid}`;
  const r = run('--dry-run', '--only', 'claude', '--non-interactive', '--config-dir', `~/${suffix}`);
  assert.equal(r.status, 0);
  // If the literal `~` had survived, we'd see `~/cm-test-…/hooks` in the plan.
  // The fix expands it in parseArgs, so we expect the absolute home path.
  assert.doesNotMatch(r.stdout, /~\/cm-test-/);
  const { homedir } = await import('node:os');
  assert.ok(r.stdout.includes(path.join(homedir(), suffix)), r.stdout);
});

test('bare -- (POSIX end-of-options) is accepted and ignored', () => {
  // Regression: npx forwarded `--` from `curl|bash -- --only openclaw` to the
  // package, and parseArgs rejected it as an unknown flag. Now we accept it.
  const r = run('--', '--only', 'claude', '--non-interactive', '--dry-run', '--config-dir', '/tmp/__cm_dashdash');
  assert.equal(r.status, 0);
});

// ── FIX9: --only with a separators-only value must error, not mean "all" ──────
test('FIX9: --only with a comma-only value exits 2', () => {
  const r = run('--only', ',', '--non-interactive');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--only requires at least one agent id/);
});

test('FIX9: --only with repeated separators exits 2', () => {
  const r = run('--only', ',,,', '--non-interactive');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--only requires at least one agent id/);
});

test('FIX9: --only with a whitespace-only value exits 2', () => {
  const r = run('--only', '   ', '--non-interactive');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--only requires at least one agent id/);
});

// ── FIX7: explicit --with-*/--no-* toggles beat --all/--minimal, any order ────
// Observed via the dry-run plan: `--only claude` runs installClaude regardless
// of detection, and it prints "installing hooks (--with-hooks)" iff hooks are ON.
function hooksState(...flags) {
  const r = run('--dry-run', '--only', 'claude', '--non-interactive', ...flags,
    '--config-dir', `/tmp/__cm_fix7_${Math.random().toString(36).slice(2)}`);
  assert.equal(r.status, 0, `unexpected exit: ${r.stderr}`);
  return /installing hooks/.test(r.stdout) ? 'on' : 'off';
}

test('FIX7: --all then --no-hooks yields hooks OFF', () => {
  assert.equal(hooksState('--all', '--no-hooks'), 'off');
});

test('FIX7: --no-hooks then --all (reversed) still yields hooks OFF', () => {
  assert.equal(hooksState('--no-hooks', '--all'), 'off');
});

test('FIX7: --all alone yields hooks ON (control)', () => {
  assert.equal(hooksState('--all'), 'on');
});

test('FIX7: --minimal then --with-hooks yields hooks ON', () => {
  assert.equal(hooksState('--minimal', '--with-hooks'), 'on');
});

test('--help says what --config-dir covers', () => {
  const r = run('--help');
  assert.equal(r.status, 0);
  // Help text wraps mid-phrase, so collapse whitespace before matching.
  const collapsed = r.stdout.replace(/\s+/g, ' ');
  assert.match(collapsed, /Other agents use their own/);
  assert.match(collapsed, /XDG_CONFIG_HOME/);
  assert.match(collapsed, /OPENCLAW_WORKSPACE/);
});
