// The installer must never lose or leave behind what it does not own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { sandbox } from '../lib/sandbox.mjs';

const require = createRequire(import.meta.url);
const OC = require('../../bin/lib/openclaw.js');

const HBEGIN = '<!-- TLDR.MD START -->';
const HEND = '<!-- TLDR.MD END -->';
const orphanSoul = `# Soul\n${HBEGIN}\nmy precious notes\n\n${HBEGIN}\nold rules\n${HEND}\n\ntail notes\n`;

test('hermes: an orphan begin marker never costs the user their notes', (t) => {
  const s = sandbox(t);
  s.write('.hermes/SOUL.md', orphanSoul);
  assert.equal(s.install('--only', 'hermes').status, 0);
  const text = s.read('.hermes/SOUL.md');
  assert.match(text, /my precious notes/);
  assert.match(text, /tail notes/);
  assert.doesNotMatch(text, /old rules/);
  assert.match(text, /## Prime directive/);
});

test('install.sh --with-hermes: same orphan-marker rule', (t) => {
  const s = sandbox(t);
  s.write('.hermes/SOUL.md', orphanSoul);
  const r = s.sh('install.sh', '--with-hermes');
  assert.equal(r.status, 0, r.stderr);
  const text = s.read('.hermes/SOUL.md');
  assert.match(text, /my precious notes/);
  assert.match(text, /tail notes/);
  assert.doesNotMatch(text, /old rules/);
});

test('claude: a user-owned hooks/package.json survives install and uninstall', (t) => {
  const s = sandbox(t);
  const mine = '{"type":"module","name":"mine"}\n';
  s.write('.claude/hooks/package.json', mine);
  s.install('--only', 'claude', '--with-hooks');
  assert.equal(s.read('.claude/hooks/package.json'), mine);
  s.install('--uninstall');
  assert.equal(s.read('.claude/hooks/package.json'), mine);
});

test('--uninstall --only removes only the named provider', (t) => {
  const s = sandbox(t);
  s.install('--only', 'codex,grok');
  assert.equal(s.install('--uninstall', '--only', 'codex').status, 0);
  assert.equal(s.exists('.codex/skills/tldr'), false);
  assert.equal(s.exists('.grok/skills/tldr/SKILL.md'), true);
  assert.match(s.read('.grok/AGENTS.md'), /tldr-begin/);
});

test('opencode: uninstall prunes the plugin entry from opencode.jsonc', (t) => {
  const s = sandbox(t);
  s.write('.config/opencode/opencode.jsonc', '{\n  // mine\n  "theme": "x"\n}\n');
  s.install('--only', 'opencode');
  assert.match(s.read('.config/opencode/opencode.jsonc'), /plugins\/tldr/);
  s.install('--uninstall');
  const text = s.read('.config/opencode/opencode.jsonc');
  assert.doesNotMatch(text, /plugins\/tldr/);
  assert.match(text, /"theme": "x"/);
});

test('native: uninstall removes the mode flag', (t) => {
  const s = sandbox(t);
  s.install('--only', 'codex', '--with-hooks');
  s.write('.codex/.tldr-active', 'full');
  s.install('--uninstall');
  assert.equal(s.exists('.codex/.tldr-active'), false);
});

test('openclaw: re-install refreshes a stale block and keeps user text', (t) => {
  const s = sandbox(t);
  s.write('.openclaw/workspace/SOUL.md', `top\n\n${OC.MARK_BEGIN}\nSTALE RULES\n${OC.MARK_END}\n\nbottom\n`);
  assert.equal(s.install('--only', 'openclaw').status, 0);
  const text = s.read('.openclaw/workspace/SOUL.md');
  assert.doesNotMatch(text, /STALE RULES/);
  assert.match(text, /^top\n/);
  assert.match(text, /\nbottom\n$/);
  assert.match(text, /TLDR mode \(always on\)/);
});

test('uninstall reports a file it could not remove and exits 1', { skip: process.getuid?.() === 0 }, (t) => {
  const s = sandbox(t);
  s.install('--only', 'codex');
  fs.chmodSync(s.p('.codex/skills'), 0o555);
  fs.chmodSync(s.p('.codex/skills/tldr'), 0o555);
  const r = s.install('--uninstall', '--only', 'codex');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /could not remove .*skills\/tldr/);
  assert.doesNotMatch(r.stdout, /removed .*skills\/tldr/);
});

test('uninstall leaves files that never held TLDR byte-identical', (t) => {
  const s = sandbox(t);
  const odd = '{"a":1,   "hooks":{"Stop":[]}}';
  s.write('.claude/settings.json', odd);
  s.write('.codex/hooks.json', odd);
  s.write('.config/opencode/opencode.json', odd);
  const before = s.snapshot();
  s.install('--uninstall');
  assert.deepEqual(s.snapshot(), before);
});

// A file v0.21.0 shipped, byte for byte. Any path TLDR has retired will do.
const SHIPPED = 'from .cli import main\n\nmain()\n';

for (const [id, skills] of [
  ['codex', '.codex/skills'],
  ['opencode', '.config/opencode/skills'],
  ['hermes', '.hermes/skills/productivity'],
]) {
  test(`${id}: unedited files of dropped features go, anything else stays`, (t) => {
    const s = sandbox(t);
    const old = `${skills}/tldr-help/SKILL.md`, edited = `${skills}/tldr-commit/SKILL.md`;
    const setUp = () => { s.write(old, SHIPPED); s.write(edited, 'mine now\n'); };
    s.write('elsewhere/tldr-stats/SKILL.md', SHIPPED);
    setUp();
    fs.symlinkSync(s.p('elsewhere/tldr-stats'), s.p(skills, 'tldr-stats'));

    s.install('--only', id, '--dry-run');
    assert.equal(s.exists(old), true, 'a dry run removes nothing');
    for (const args of [['--only', id], ['--uninstall', '--only', id]]) {
      setUp();
      const r = s.install(...args);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(s.exists(`${skills}/tldr-help`), false);
      assert.equal(s.read(edited), 'mine now\n');
      assert.match(r.stdout + r.stderr, /kept .*tldr-commit/);
      assert.equal(s.read(`${skills}/tldr-stats/SKILL.md`), SHIPPED, 'a symlink is left alone');
    }
  });
}

test('opencode: retired commands and agents go, and so does a folder left empty', (t) => {
  const s = sandbox(t);
  const dir = '.config/opencode';
  s.write(`${dir}/commands/tldr-stats.md`, SHIPPED);
  s.write(`${dir}/commands/mine.md`, SHIPPED);
  s.write(`${dir}/agents/tldrcrew-builder.md`, SHIPPED);
  assert.equal(s.install('--only', 'opencode').status, 0);
  assert.equal(s.exists(`${dir}/commands/tldr-stats.md`), false);
  assert.equal(s.exists(`${dir}/commands/mine.md`), true);
  assert.equal(s.exists(`${dir}/agents`), false);
});

test('install and uninstall keep the permissions of your files', { skip: process.platform === 'win32' }, (t) => {
  const box = sandbox(t);
  const mine = {
    '.codex/AGENTS.md': ['my rules\n', 0o444],
    '.codex/hooks.json': ['{ "keep": true }', 0o664],
    '.config/opencode/opencode.json': ['{ "theme": "x" }', 0o644],
    '.hermes/SOUL.md': ['my soul\n', 0o600],
  };
  for (const [file, [text, mode]] of Object.entries(mine)) {
    box.write(file, text);
    fs.chmodSync(box.p(file), mode);
  }
  const check = (when) => {
    for (const [file, [, mode]] of Object.entries(mine)) {
      assert.equal((fs.statSync(box.p(file)).mode & 0o777).toString(8), mode.toString(8), `${file} ${when}`);
    }
  };
  assert.equal(box.install('--only', 'codex,opencode,hermes').status, 0);
  for (const [file, [text]] of Object.entries(mine)) assert.notEqual(box.read(file), text, `${file} was changed`);
  check('after install');
  assert.equal(box.install('--uninstall').status, 0);
  check('after uninstall');
});

test('status says when the hooks of an install are missing', (t) => {
  const box = sandbox(t);
  box.write('.codex/hooks.json', '{ broken');
  const on = box.install('--only', 'codex');
  assert.match(on.stdout + on.stderr, /codex-hooks/);
  let status = box.install('status').stdout;
  assert.match(status, /Codex CLI +needs an update/);
  assert.match(status, /hooks \(missing\)/);

  box.write('.codex/hooks.json', '{}');
  box.install('--only', 'codex');
  assert.match(box.install('status').stdout, /Codex CLI +up to date/);

  // Going without hooks is a choice, not a fault.
  box.install('--uninstall', '--only', 'codex');
  box.install('--only', 'codex', '--no-hooks');
  status = box.install('status').stdout;
  assert.match(status, /Codex CLI +up to date/);
  assert.doesNotMatch(status, /missing/);
});
