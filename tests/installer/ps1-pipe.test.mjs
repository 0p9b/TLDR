// The PowerShell hook scripts in src/hooks/ can be piped: irm <url> | iex.
// Under `iex` there is no file behind the script: $PSScriptRoot and
// $MyInvocation.MyCommand.Path are null, and using them unguarded crashes. The
// first tests read the source; the rest run it, where pwsh is installed (CI).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ROOT, sandbox } from '../lib/sandbox.mjs';

const { PINNED_REF } = createRequire(import.meta.url)('../../bin/lib/manifest.js');
const code = (name) => fs.readFileSync(path.join(ROOT, 'src', 'hooks', name), 'utf8')
  .split('\n').filter(l => !/^\s*#/.test(l)).join('\n');

for (const name of ['install.ps1', 'tldr-install.ps1', 'uninstall.ps1']) {
  test(`${name} is safe to pipe to iex and forwards like its .sh twin`, () => {
    const body = code(name);
    assert.doesNotMatch(body, /MyCommand\.Path|PSCommandPath/);
    assert.match(body, /if \(\$PSScriptRoot\) \{\s*\$Installer = Join-Path \$PSScriptRoot "..\/..\/bin\/install\.js"/);
    assert.match(body, name === 'uninstall.ps1' ? /@\("--uninstall", "--hooks-only"\)/ : /@\("--hooks-only"\)/);
    assert.ok(body.includes(`else { "${PINNED_REF}" }`), 'pinned to the same version as the installer');
  });
}

const hasPwsh = spawnSync('pwsh', ['-NoProfile', '-Command', 'exit 0']).status === 0;
const skip = hasPwsh ? false : 'pwsh is not installed';

// Runs pwsh in the sandbox, which has its own HOME and a stub folder first on PATH.
const pwsh = (s, args, opts = {}) => {
  const bin = spawnSync('sh', ['-c', 'command -v pwsh'], { encoding: 'utf8' }).stdout.trim();
  return spawnSync(bin, ['-NoProfile', '-NonInteractive', ...args], { env: s.env, cwd: s.home, encoding: 'utf8', ...opts });
};
const script = (name) => path.join(ROOT, name);

test('every .ps1 file parses', { skip }, (t) => {
  const s = sandbox(t);
  for (const name of ['install.ps1', ...fs.readdirSync(script('src/hooks')).filter(f => f.endsWith('.ps1')).map(f => `src/hooks/${f}`)]) {
    const r = pwsh(s, ['-Command', `$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${script(name)}', [ref]$null, [ref]$e); $e | ForEach-Object { $_.Message }; exit $e.Count`]);
    assert.equal(r.status, 0, `${name}: ${r.stdout}${r.stderr}`);
  }
});

for (const [name, args] of [
  ['install.ps1', '--hooks-only'], ['tldr-install.ps1', '--hooks-only'], ['uninstall.ps1', '--uninstall --hooks-only'],
]) {
  test(`${name} piped into iex asks for the pinned version`, { skip }, (t) => {
    const s = sandbox(t);
    s.stub('npx');
    const r = pwsh(s, ['-Command', `Get-Content -Raw '${script(`src/hooks/${name}`)}' | Invoke-Expression`]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(s.calls(), [`npx --allow-remote=root -y https://codeload.github.com/0p9b/TLDR/tar.gz/${PINNED_REF} ${args}`]);
  });
}

test('install.ps1 and uninstall.ps1 do the same from a clone as their .sh twins', { skip }, (t) => {
  const s = sandbox(t), twin = sandbox(t);
  const files = (box) => Object.keys(box.snapshot()).filter(f => /^\.claude\//.test(f)).sort();
  assert.equal(twin.sh('src/hooks/install.sh').status, 0);
  const on = pwsh(s, ['-File', script('src/hooks/install.ps1')]);
  assert.equal(on.status, 0, on.stdout + on.stderr);
  assert.deepEqual(files(s), files(twin));
  const off = pwsh(s, ['-File', script('src/hooks/uninstall.ps1')]);
  assert.equal(off.status, 0, off.stdout + off.stderr);
  assert.equal(s.exists('.claude/hooks/tldr'), false);
});

test('the root install.ps1 forwards its arguments', { skip }, (t) => {
  const s = sandbox(t);
  const r = pwsh(s, ['-File', script('install.ps1'), '--only', 'codex', '--non-interactive']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(s.exists('.codex/skills/tldr/SKILL.md'), true);
});

test('tldr-statusline.ps1 shows what its .sh twin shows', { skip }, (t) => {
  const s = sandbox(t);
  s.write('.claude/.tldr-active', 'full');
  s.write('.claude/.tldr-sessions/one', 'ultra');
  s.write('.claude/.tldr-sessions/two', 'off');
  const hashed = crypto.createHash('sha256').update('chat:1').digest('hex');
  s.write(`.claude/.tldr-sessions/${hashed}`, 'lite');
  for (const input of ['', '{"session_id":"one"}', '{"session_id":"two"}', '{"session_id":"../x"}', '{"session_id":"chat:1"}']) {
    const ps = pwsh(s, ['-File', script('src/hooks/tldr-statusline.ps1')], { input });
    const sh = spawnSync('bash', [script('src/hooks/tldr-statusline.sh')], { env: s.env, input, encoding: 'utf8' });
    assert.equal(ps.status, 0, ps.stderr);
    assert.equal(ps.stdout, sh.stdout, `input ${input}`);
  }
});
