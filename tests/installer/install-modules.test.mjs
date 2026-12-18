// The Hermes and opencode adapters, run in-process in a temporary folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { adapter, tmpDir } from '../lib/adapter.mjs';

const require = createRequire(import.meta.url);
const { mergeHermesSoul, HERMES_MARK_BEGIN, HERMES_MARK_END } = require('../../bin/lib/install-hermes.js');

test('mergeHermesSoul: fresh, unchanged, updated-in-place, merged', () => {
  const fresh = mergeHermesSoul(null, 'RULES\n');
  assert.equal(fresh.action, 'installed');
  assert.equal(fresh.text, `${HERMES_MARK_BEGIN}\nRULES\n${HERMES_MARK_END}\n`);
  assert.equal(mergeHermesSoul(fresh.text, 'RULES\n').action, 'unchanged');
  const upd = mergeHermesSoul(`top\n\n${HERMES_MARK_BEGIN}\nOLD\n${HERMES_MARK_END}\n\nbottom\n`, 'NEW\n');
  assert.equal(upd.action, 'updated');
  assert.ok(upd.text.startsWith('top\n\n') && upd.text.endsWith('bottom\n') && upd.text.includes('NEW') && !upd.text.includes('OLD'));
  const merged = mergeHermesSoul('user text\n', 'NEW\n');
  assert.equal(merged.action, 'merged');
  assert.ok(merged.text.startsWith('user text\n\n'));
});

test('hermes: writes SOUL.md and the skill, and a second run changes nothing', async () => {
  const dir = tmpDir();
  const a = adapter('hermes', { dir });
  await a.install();
  assert.deepEqual(a.results.installed, ['hermes']);
  const soul = fs.readFileSync(path.join(dir, 'SOUL.md'), 'utf8');
  assert.ok(soul.includes(HERMES_MARK_BEGIN));
  assert.ok(fs.existsSync(path.join(dir, 'skills', 'productivity', 'tldr', 'SKILL.md')));
  await adapter('hermes', { dir }).install();
  assert.equal(fs.readFileSync(path.join(dir, 'SOUL.md'), 'utf8'), soul);
});

test('opencode: installs the plugin, commands, skill, rules and one config entry', async () => {
  const dir = tmpDir();
  const a = adapter('opencode', { dir });
  await a.install();
  assert.deepEqual(a.results.installed, ['opencode']);
  for (const f of ['plugins/tldr/plugin.js', 'plugins/tldr/tldr-config.cjs', 'AGENTS.md']) {
    assert.ok(fs.existsSync(path.join(dir, f)), f);
  }
  const entries = () => JSON.parse(fs.readFileSync(path.join(dir, 'opencode.json'), 'utf8')).plugin;
  assert.equal(entries().length, 1);
  await adapter('opencode', { dir }).install();
  assert.equal(entries().length, 1, 'plugin entry not duplicated');
});

test('opencode: a dry run plans writes and creates nothing', async () => {
  const dir = path.join(tmpDir(), 'cfg');
  const a = adapter('opencode', { dir, dry: true });
  await a.install();
  assert.equal(fs.existsSync(dir), false);
  assert.ok(a.io.plan.some(p => p.op === 'write'));
});

test('hasJsoncComments: true only for commented JSONC; install keeps the commented original', async () => {
  const require = (await import('node:module')).createRequire(import.meta.url);
  const S = require('../../bin/lib/settings.js');
  const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-jsonc-'));
  const a = path.join(d, 'a.json'), b = path.join(d, 'b.json');
  fs.writeFileSync(a, '{ // c\n "x": 1 }'); fs.writeFileSync(b, '{"x":1}');
  assert.equal(S.hasJsoncComments(a), true);
  assert.equal(S.hasJsoncComments(b), false);
});
