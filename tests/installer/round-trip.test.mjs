// Install, then uninstall, for every agent that gets files: afterwards the
// folder holds exactly what it held before, apart from the .bak copies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, sandbox } from '../lib/sandbox.mjs';

const require = createRequire(import.meta.url);
const { PROVIDERS } = require('../../bin/lib/providers.js');

const FILE_AGENTS = PROVIDERS.filter(p => p.native || ['claude', 'opencode', 'openclaw', 'hermes'].includes(p.id));
const withoutBackups = (snap) => Object.fromEntries(Object.entries(snap).filter(([f]) => !/\.bak$/.test(f)));
const rel = (p) => p.replace(/^(\$HOME|~)\//, '');

// Files a user would already have, in the places we write to.
function seed(box, prov) {
  if (prov.id === 'claude') {
    box.write('.claude/settings.json', '{\n  // mine\n  "model": "opus",\n  "hooks": { "SessionStart": [ { "hooks": [ { "type": "command", "command": "echo hi" } ] } ] }\n}\n');
    box.write('.claude/hooks/mine.js', '// mine\n');
  } else if (prov.id === 'opencode') {
    box.write('.config/opencode/opencode.json', '{\n  // mine\n  "plugin": ["./plugins/other.js"],\n  "theme": "x"\n}\n');
    box.write('.config/opencode/AGENTS.md', 'my rules\n');
    box.write('.config/opencode/commands/mine.md', 'mine\n');
  } else if (prov.id === 'hermes') {
    box.write('.hermes/SOUL.md', '# soul\n\nmine\n');
  } else if (prov.id === 'openclaw') {
    box.write('.openclaw/workspace/SOUL.md', '# soul, no newline at the end');
  } else {
    const n = prov.native;
    const dir = rel(n.dir);
    const rules = n.rules === null ? null : (path.isAbsolute(n.rules || '') || (n.rules || '').startsWith('$HOME') ? rel(n.rules) : path.join(dir, n.rules || 'AGENTS.md'));
    if (rules) {
      // rulesMode 'file': the whole file is ours, so seed a sibling user rule instead.
      if (n.rulesMode === 'file') box.write(path.join(path.dirname(rules), 'mine.md'), 'my rules\n');
      else box.write(rules, 'my rules\r\nwith CRLF\r\n');
    }
    if (n.hooks) box.write(path.join(dir, n.hooks.file), '{ "keep": true }');
    const skillsDir = n.skillsDir ? rel(n.skillsDir) : path.join(dir, 'skills');
    box.write(path.join(skillsDir, 'mine', 'SKILL.md'), 'mine\n');
  }
}

for (const prov of FILE_AGENTS) {
  for (const start of ['empty', 'with user files', ...(prov.id === 'opencode' ? ['opencode v2'] : [])]) {
    test(`${prov.id}: install then uninstall leaves the folder as it was (${start})`, (t) => {
      const box = sandbox(t);
      box.stub('pi');
      // OpenClaw has nowhere to install to until it has made its workspace.
      fs.mkdirSync(box.p('.openclaw/workspace'), { recursive: true });
      if (start === 'opencode v2') box.write('.config/opencode/opencode.json', '{\n  // mine\n  "plugins": ["./plugins/other"]\n}\n');
      else if (start !== 'empty') seed(box, prov);
      const before = box.snapshot();

      const on = box.install('--only', prov.id, '--with-hooks', '--with-statusline');
      const installed = box.snapshot();
      assert.ok(Object.keys(installed).length > Object.keys(before).length, on.stdout + on.stderr);

      const again = box.install('--only', prov.id, '--with-hooks', '--with-statusline');
      assert.deepEqual(box.snapshot(), installed, 'a second install changes nothing\n' + again.stdout);

      const off = box.install('--uninstall', '--only', prov.id);
      assert.equal(off.status, 0, off.stdout + off.stderr);
      assert.deepEqual(withoutBackups(box.snapshot()), before);
    });
  }
}

test('status names each install, what is stale and what the user changed', (t) => {
  const box = sandbox(t);
  assert.match(box.install('status').stdout, /not installed for any agent/);
  box.install('--only', 'codex,prime');
  const before = box.snapshot();
  let out = box.install('status').stdout;
  assert.match(out, /Codex.*up to date\n/);
  assert.deepEqual(box.snapshot(), before, 'status changes nothing');

  fs.appendFileSync(box.p('.codex/skills/tldr/SKILL.md'), '\nmy line\n');
  box.write('.prime/agent/AGENTS.md', box.read('.prime/agent/AGENTS.md').replace(/(tldr-begin -->\n)/, '$1old text\n'));
  out = box.install('status').stdout;
  assert.match(out, /Codex.*up to date, with your changes/);
  assert.match(out, /Prime.*needs an update/);
});

test('update reinstalls what is installed, keeps edits, and only names other agents', (t) => {
  const box = sandbox(t);
  box.stub('grok');
  box.install('--only', 'codex', '--no-hooks');
  box.write('.codex/AGENTS.md', box.read('.codex/AGENTS.md').replace(/(tldr-begin -->\n)/, '$1old text\n'));
  fs.appendFileSync(box.p('.codex/skills/tldr/SKILL.md'), '\nmy line\n');
  const r = box.install('--recorded');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(box.read('.codex/AGENTS.md'), /old text/);
  assert.match(box.read('.codex/skills/tldr/SKILL.md'), /my line/);
  assert.equal(box.exists('.codex/hooks.json'), false, 'hooks stay off');
  assert.equal(box.exists('.grok/AGENTS.md'), false);
  assert.match(r.stdout, /also found[^\n]*Grok/);
});

test('a damaged install record is treated as empty and rewritten', (t) => {
  const box = sandbox(t);
  box.install('--only', 'codex');
  box.write('.tldr/install.json', '{ nope');
  assert.match(box.install('status').stdout, /Codex.*up to date/);
  box.install('--only', 'codex');
  assert.equal(JSON.parse(box.read('.tldr/install.json')).installs[0].id, 'codex');
  assert.equal(fs.statSync(box.p('.tldr/install.json')).mode & 0o777, 0o600);
});

test('an agent that needs the repo says so when the installer was copied out alone', (t) => {
  const box = sandbox(t);
  fs.cpSync(path.join(ROOT, 'bin'), box.p('lone', 'bin'), { recursive: true });
  const { status, stderr } = require('node:child_process').spawnSync(process.execPath,
    [box.p('lone/bin/install.js'), '--only', 'codex', '--non-interactive'], { env: box.env, encoding: 'utf8' });
  assert.equal(status, 1);
  assert.match(stderr, /requires a local clone/);
  assert.equal(box.exists('.codex'), false);
});

test('Pi-Bolt is installed and removed as Pi, with its own command', (t) => {
  const box = sandbox(t);
  box.stub('pi-bolt');
  const on = box.install();
  assert.equal(on.status, 0, on.stdout + on.stderr);
  assert.ok(box.exists('.pi/agent/AGENTS.md'));
  box.install('uninstall');
  const ext = box.p('.pi/agent/extensions/tldr');
  assert.deepEqual(box.calls(), [`pi-bolt install ${ext}`, `pi-bolt remove ${ext}`]);
});

test('Vibe, Lite Agent and A0 Lite are found by their commands', (t) => {
  const box = sandbox(t);
  for (const cmd of ['vibe', 'lite-agent', 'a0lite']) box.stub(cmd);
  const on = box.install();
  assert.equal(on.status, 0, on.stdout + on.stderr);
  for (const dir of ['.vibe', '.lite-agent', '.a0lite/config/.a0lite']) {
    assert.match(box.read(`${dir}/AGENTS.md`), /tldr-begin/);
    assert.ok(box.exists(`${dir}/skills/tldr/SKILL.md`), dir);
  }
  assert.deepEqual(box.calls(), [], 'no npx, no agent run');
});
