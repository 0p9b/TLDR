// install.sh: the prompt-only copier.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox, ROOT } from '../lib/sandbox.mjs';

const frontmatterBlocks = (text) => {
  let n = 0;
  let rest = text;
  for (let m; (m = /^\s*---\n[\s\S]*?\n---\n/.exec(rest)); rest = rest.slice(m[0].length)) n++;
  return n;
};

test('every command file has exactly one frontmatter block, or none for plain bodies', (t) => {
  const s = sandbox(t);
  const r = s.sh('install.sh');
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['.config/opencode/commands/tldr.md', '.factory/commands/tldr.md']) {
    assert.equal(frontmatterBlocks(s.read(f)), 1, f);
  }
});

test('the claude skill is the real skill, not the slash-command text', (t) => {
  const s = sandbox(t);
  s.sh('install.sh');
  assert.equal(s.read('.claude/skills/tldr/SKILL.md'), fs.readFileSync(path.join(ROOT, 'skills/tldr/SKILL.md'), 'utf8'));
});

test('a second run changes nothing', (t) => {
  const s = sandbox(t);
  s.sh('install.sh', '--with-hermes');
  const before = s.snapshot();
  s.sh('install.sh', '--with-hermes');
  assert.deepEqual(s.snapshot(), before);
});

test('the check at the end finds every file it wrote', (t) => {
  const r = sandbox(t).sh('install.sh', '--with-hermes');
  const paths = (word) => r.stdout.split('\n').filter(l => l.startsWith(word)).map(l => l.slice(word.length + 1)).sort();
  assert.deepEqual(paths('✗'), []);
  assert.ok(paths('INSTALLED').length > 10);
  assert.deepEqual(paths('✓'), paths('INSTALLED'));
});
