// In-process tests for the fenced ruleset writer/stripper and the native adapter,
// driven through the io seam (realIO into a temp dir, dryIO for the plan).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { realIO, dryIO } = require('../../bin/lib/io.js');
const { writeFencedRuleset, stripFencedRuleset, rulesetState, BEGIN, END, SENTINEL } = require('../../bin/lib/rules-file.js');
import { adapter } from '../lib/adapter.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-rules-'));
const mk = () => {
  const notes = [];
  const note = (s) => notes.push(s);
  return { notes, note, io: realIO({ run: () => ({ status: 0 }), out: note }) };
};
const count = (s, m) => s.split(m).length - 1;

test('writeFencedRuleset: fresh file gets one fenced block', () => {
  const f = path.join(tmp(), 'AGENTS.md');
  const { io, note } = mk();
  writeFencedRuleset(f, repoRoot, { io, note });
  const s = fs.readFileSync(f, 'utf8');
  assert.equal(count(s, BEGIN), 1);
  assert.equal(count(s, END), 1);
});

test('writeFencedRuleset: idempotent, and preserves user content around the block', () => {
  const f = path.join(tmp(), 'AGENTS.md');
  fs.writeFileSync(f, '# mine\n\nkeep this\n');
  const { io, note, notes } = mk();
  writeFencedRuleset(f, repoRoot, { io, note });
  const first = fs.readFileSync(f, 'utf8');
  assert.ok(first.startsWith('# mine\n\nkeep this\n'));
  writeFencedRuleset(f, repoRoot, { io, note });
  assert.equal(fs.readFileSync(f, 'utf8'), first, 'second run is byte-identical');
  assert.ok(notes.some(n => /already contains the current TLDR ruleset/.test(n)));
});

test('writeFencedRuleset: refreshes a stale block in place', () => {
  const f = path.join(tmp(), 'AGENTS.md');
  fs.writeFileSync(f, `top\n${BEGIN}\nOLD RULES\n${END}\nbottom\n`);
  const { io, note } = mk();
  writeFencedRuleset(f, repoRoot, { io, note });
  const s = fs.readFileSync(f, 'utf8');
  assert.ok(!s.includes('OLD RULES'));
  assert.ok(s.startsWith('top\n') && s.endsWith('bottom\n'));
  assert.equal(count(s, BEGIN), 1);
});

test('writeFencedRuleset: legacy unfenced block is left unless --force', () => {
  const f = path.join(tmp(), 'AGENTS.md');
  fs.writeFileSync(f, `${SENTINEL}\nold\n`);
  const { io, note } = mk();
  writeFencedRuleset(f, repoRoot, { io, note });
  assert.equal(fs.readFileSync(f, 'utf8'), `${SENTINEL}\nold\n`);
  writeFencedRuleset(f, repoRoot, { io, note, force: true });
  assert.equal(count(fs.readFileSync(f, 'utf8'), BEGIN), 1);
});

test('writeFencedRuleset: a planted symlink is replaced, not written through', () => {
  const d = tmp();
  const target = path.join(d, 'victim');
  fs.writeFileSync(target, 'secret');
  const f = path.join(d, 'AGENTS.md');
  fs.symlinkSync(target, f);
  const { io, note } = mk();
  writeFencedRuleset(f, repoRoot, { io, note });
  assert.equal(fs.readFileSync(target, 'utf8'), 'secret');
  assert.equal(fs.lstatSync(f).isSymbolicLink(), false);
});

test('stripFencedRuleset: removes the block, keeps user text; deletes a file with nothing else', () => {
  const d = tmp();
  const { io, note } = mk();
  const a = path.join(d, 'a.md');
  fs.writeFileSync(a, 'mine\n');
  writeFencedRuleset(a, repoRoot, { io, note });
  assert.equal(stripFencedRuleset(a, { io, note }), true);
  assert.equal(fs.readFileSync(a, 'utf8'), 'mine\n');
  const b = path.join(d, 'b.md');
  writeFencedRuleset(b, repoRoot, { io, note });
  assert.equal(stripFencedRuleset(b, { io, note }), true);
  assert.equal(fs.existsSync(b), false);
  assert.equal(stripFencedRuleset(b, { io, note }), false, 'missing file is a no-op');
});

test('writeFencedRuleset: level picks the rules; off strips the block and keeps user text', () => {
  const d = tmp();
  const { io, note } = mk();
  const f = path.join(d, 'AGENTS.md');
  fs.writeFileSync(f, 'mine\n');
  writeFencedRuleset(f, repoRoot, { io, note, level: 'full' });
  assert.match(fs.readFileSync(f, 'utf8'), /TLDR MODE ACTIVE — level: full/);
  assert.equal(rulesetState(f, repoRoot, 'full'), 'installed');
  assert.equal(rulesetState(f, repoRoot, 'ultra'), 'stale');
  writeFencedRuleset(f, repoRoot, { io, note, level: 'off' });
  assert.equal(fs.readFileSync(f, 'utf8'), 'mine\n');
  assert.equal(rulesetState(f, repoRoot, 'off'), 'installed');
  const g = path.join(d, 'only-block.md');
  writeFencedRuleset(g, repoRoot, { io, note, level: 'full' });
  writeFencedRuleset(g, repoRoot, { io, note, level: 'off' });
  assert.equal(fs.existsSync(g), false);
});

test('rulesetState at off flags a leftover block as stale', () => {
  const f = path.join(tmp(), 'AGENTS.md');
  const { io, note } = mk();
  writeFencedRuleset(f, repoRoot, { io, note });
  assert.equal(rulesetState(f, repoRoot, 'off'), 'stale');
});

test('writeFencedRuleset: a repo without src/hooks falls back to the ultra file', () => {
  const fake = tmp();
  fs.mkdirSync(path.join(fake, 'src', 'rules'), { recursive: true });
  fs.copyFileSync(path.join(repoRoot, 'src', 'rules', 'tldr-activate.md'), path.join(fake, 'src', 'rules', 'tldr-activate.md'));
  const f = path.join(tmp(), 'AGENTS.md');
  const { io, note } = mk();
  writeFencedRuleset(f, fake, { io, note, level: 'ultra' });
  assert.match(fs.readFileSync(f, 'utf8'), /TLDR MODE ACTIVE — level: ultra/);
});

test('writeFencedRuleset under dryIO plans one write and touches nothing', () => {
  const f = path.join(tmp(), 'AGENTS.md');
  const notes = [];
  const io = dryIO({ note: (s) => notes.push(s), run: () => ({ status: 0 }) });
  writeFencedRuleset(f, repoRoot, { io, note: (s) => notes.push(s) });
  assert.equal(fs.existsSync(f), false);
  assert.deepEqual(io.plan.map(p => p.op), ['write']);
});

const prov = (dir, rules = 'AGENTS.md') => ({ id: 'x', label: 'X', native: { dir, rules, skills: 'skills' } });

test('native: skill and fenced rules land in the agent folder', async () => {
  const a = adapter(prov(tmp()));
  await a.install();
  assert.deepEqual(a.results.installed, ['x']);
  assert.ok(fs.existsSync(path.join(a.dir, 'skills', 'tldr', 'SKILL.md')));
  assert.equal(count(fs.readFileSync(path.join(a.dir, 'AGENTS.md'), 'utf8'), BEGIN), 1);
});

test('native: a dry run plans the same work without writing', async () => {
  const a = adapter(prov(path.join(tmp(), 'agent')), { dry: true });
  await a.install();
  assert.equal(fs.existsSync(a.dir), false);
  const ops = a.io.plan.map(p => p.op);
  assert.ok(ops.includes('mkdir') && ops.includes('write'));
  assert.deepEqual(a.results.installed, ['x']);
});

test('native: rules: null installs the skill only', async () => {
  const a = adapter(prov(tmp(), null));
  await a.install();
  assert.equal(fs.existsSync(path.join(a.dir, 'AGENTS.md')), false);
  assert.ok(fs.existsSync(path.join(a.dir, 'skills', 'tldr')));
});

test('legacy block + user text: --force keeps a backup; uninstall never deletes user lines', () => {
  const d = tmp();
  const { io, note } = mk();
  const f = path.join(d, 'AGENTS.md');
  const orig = `mine\n${SENTINEL}\nold\n\nkeep me\n`;
  fs.writeFileSync(f, orig);
  writeFencedRuleset(f, repoRoot, { io, note, force: true });
  assert.equal(fs.readFileSync(f + '.tldr-legacy.bak', 'utf8'), orig);
  const g = path.join(d, 'B.md');
  fs.writeFileSync(g, `${SENTINEL}\nold\n\nmy own rules\n`);
  stripFencedRuleset(g, { io, note });
  assert.match(fs.readFileSync(g, 'utf8'), /my own rules/);
});

test('nativeDir expands ~ in the env override', () => {
  const { nativeDir } = require('../../bin/lib/install-native.js');
  process.env.TLDR_TEST_HOME = '~/x-dsh';
  try { assert.equal(nativeDir({ dir: '$HOME/.d', env: 'TLDR_TEST_HOME' }), path.join(os.homedir(), 'x-dsh')); }
  finally { delete process.env.TLDR_TEST_HOME; }
});
