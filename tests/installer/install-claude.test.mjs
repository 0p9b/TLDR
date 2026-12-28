// The claude, gemini and npx-skills adapters. Every command is answered by the
// test, so no CLI is spawned and nothing is written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adapter, tmpDir } from '../lib/adapter.mjs';

const REPO = '0p9b/TLDR';
const plugin = (over) => JSON.stringify([{ id: 'tldr@tldr', scope: 'user', enabled: true, version: '0.1.0', ...over }]);
const says = (stdout) => () => ({ status: 0, stdout });
const claude = (o) => adapter('claude', { dir: tmpDir(), ...o });

test('claude: a fresh install adds the marketplace, then the plugin', async () => {
  const a = claude({ capture: says('[]') });
  await a.install();
  assert.deepEqual(a.calls, [`claude plugin marketplace add ${REPO}`, 'claude plugin install tldr@tldr']);
  assert.deepEqual(a.results.installed, ['claude']);
});

test('claude: an installed plugin is left alone, and --force updates it', async () => {
  const a = claude({ capture: says(plugin()) });
  await a.install();
  assert.deepEqual(a.calls, []);
  assert.deepEqual(a.results.skipped, [['claude', 'plugin already installed']]);

  const b = claude({ capture: says(plugin()), opts: { force: true } });
  await b.install();
  assert.deepEqual(b.calls, ['claude plugin marketplace update tldr', 'claude plugin update tldr@tldr']);
  assert.deepEqual(b.results.installed, ['claude']);
});

test('claude: an out-of-date plugin is updated without --force', async () => {
  const a = claude({ capture: says(plugin({ installPath: tmpDir() })) });
  await a.install();
  assert.deepEqual(a.calls, ['claude plugin marketplace update tldr', 'claude plugin update tldr@tldr']);
  assert.deepEqual(a.results.installed, ['claude']);
});

test('claude: an older CLI without --json still has its plugin recognised', async () => {
  const a = claude({ capture: (cmd, args) => (args.includes('--json') ? { status: 1, stdout: '' } : { status: 0, stdout: 'tldr@tldr 0.20.0' }) });
  await a.install();
  assert.deepEqual(a.calls, []);
});

test('claude: a project-only plugin does not count as installed for the user', async () => {
  const a = claude({ capture: says(plugin({ scope: 'project' })) });
  await a.install();
  assert.ok(a.calls.includes('claude plugin install tldr@tldr'));
});

test('claude: a failed plugin install is recorded as failed, not installed', async () => {
  const a = claude({ capture: says('[]'), run: () => ({ status: 1 }) });
  await a.install();
  assert.equal(a.results.failed[0][0], 'claude');
  assert.deepEqual(a.results.installed, []);
});

test('claude: separate hooks are wired only when the plugin is off or missing', async () => {
  const on = claude({ capture: says(plugin()), opts: { withHooks: true } });
  await on.install();
  assert.equal(on.status().hooks, 'absent');

  const off = claude({ capture: says(plugin({ enabled: false })), opts: { withHooks: true } });
  await off.install();
  assert.equal(off.status().hooks, 'installed');

  const none = claude({ hasCmd: () => false, opts: { withHooks: true } });
  await none.install();
  assert.equal(none.status().hooks, 'installed');
  assert.deepEqual(none.results.installed, ['claude-hooks']);
});

test('claude: installing the plugin takes out the separate hooks it replaces', async () => {
  const dir = tmpDir();
  await claude({ dir, hasCmd: () => false, opts: { withHooks: true } }).install();
  const a = claude({ dir, capture: says(plugin()), opts: { withHooks: true } });
  assert.equal(a.status().hooks, 'installed');
  await a.install();
  assert.equal(a.status().hooks, 'absent');
});

test('claude: status compares the plugin by its files, not by the commit Claude Code names it by', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const installPath = tmpDir();
  for (const d of ['src/hooks', 'skills/tldr']) fs.cpSync(path.join(root, d), path.join(installPath, d), { recursive: true });
  const state = () => claude({ capture: says(plugin({ version: 'e9bcdc7a9bad', installPath })) }).status()['plugin e9bcdc7a9bad'];
  assert.equal(state(), 'installed');

  const skill = path.join(installPath, 'skills', 'tldr', 'SKILL.md');
  fs.writeFileSync(skill, fs.readFileSync(skill, 'utf8').replace(/\n/g, '\r\n'));
  assert.equal(state(), 'installed', 'a Windows checkout is the same version');
  fs.appendFileSync(skill, 'older text');
  assert.equal(state(), 'stale');
  fs.rmSync(skill);
  assert.equal(state(), 'stale');
});

test('gemini: skips when the extension is there, otherwise installs from the repo URL', async () => {
  const there = adapter('gemini', { capture: says('tldr 1.0') });
  await there.install();
  assert.deepEqual(there.calls, []);
  assert.deepEqual(there.results.skipped, [['gemini', 'extension already installed']]);

  const fresh = adapter('gemini');
  await fresh.install();
  assert.deepEqual(fresh.calls, [`gemini extensions install https://github.com/${REPO}`]);
  assert.deepEqual(fresh.results.installed, ['gemini']);
});

test('npx skills: add is scoped to one agent, and a non-zero exit is a failure', async () => {
  const a = adapter('windsurf');
  await a.install();
  assert.equal(a.calls.length, 1);
  assert.match(a.calls[0], /^npx -y skills add 0p9b\/TLDR -a \S+ -s \* -g --yes$/);
  assert.deepEqual(a.results.installed, ['windsurf']);

  const b = adapter('windsurf', { run: () => ({ status: 1 }) });
  await b.install();
  assert.equal(b.results.failed[0][0], 'windsurf');
});
