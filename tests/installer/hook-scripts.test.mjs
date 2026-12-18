// src/hooks/{install,tldr-install,uninstall}.sh: old entry points that
// forward to the installer. From a clone they run it; piped, they ask npx for
// the pinned version. The .ps1 twins are in ps1-pipe.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, sandbox } from '../lib/sandbox.mjs';

const { PINNED_REF } = createRequire(import.meta.url)('../../bin/lib/manifest.js');
const SETTINGS = '.claude/settings.json';
const source = (name) => fs.readFileSync(path.join(ROOT, 'src', 'hooks', name), 'utf8');
const pluginListed = (on) => `case "$*" in *"plugin list"*) echo '[{"id":"tldr@tldr","scope":"user","enabled":${on}}]';; esac`;

for (const name of ['install.sh', 'tldr-install.sh']) {
  test(`${name} installs the hooks and leaves the plugin alone`, (t) => {
    const s = sandbox(t);
    s.stub('claude', 'echo "[]"');
    const r = s.sh(`src/hooks/${name}`);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(s.exists('.claude/hooks/tldr/tldr-activate.js'));
    assert.match(s.read(SETTINGS), /tldr-mode-tracker\.js/);
    assert.deepEqual(s.calls().filter(c => /install|marketplace|update/.test(c)), []);
  });
}

test('uninstall.sh puts everything back, and the first backup stays', (t) => {
  const s = sandbox(t);
  const mine = '{\n  "model": "opus"\n}\n';
  s.write(SETTINGS, mine);
  s.sh('src/hooks/install.sh');
  s.sh('src/hooks/install.sh', '--force');
  const r = s.sh('src/hooks/uninstall.sh');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(s.read(SETTINGS)), JSON.parse(mine));
  assert.equal(s.read(`${SETTINGS}.bak`), mine);
  assert.ok(!s.exists('.claude/hooks'));
});

test('with the plugin on, install.sh adds nothing and uninstall.sh keeps the plugin', (t) => {
  const s = sandbox(t);
  s.stub('claude', pluginListed(true));
  s.sh('src/hooks/install.sh');
  assert.ok(!s.exists('.claude/hooks'), 'two sets of hooks would send TLDR twice');
  s.write('.claude/.tldr-active', 'ultra');
  s.sh('src/hooks/uninstall.sh');
  assert.equal(s.read('.claude/.tldr-active'), 'ultra', "the plugin's state");
  assert.deepEqual(s.calls().filter(c => /uninstall|remove|install /.test(c)), []);
});

test('tldr update keeps a hooks-only install hooks-only', (t) => {
  const s = sandbox(t);
  s.stub('claude', 'echo "[]"');
  s.sh('src/hooks/install.sh');
  const r = s.install('--recorded');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(s.calls().filter(c => /install|marketplace/.test(c)), []);
});

test('unreadable settings.json: fails and changes nothing', (t) => {
  const s = sandbox(t);
  s.write(SETTINGS, '{ broken');
  const before = s.snapshot();
  const r = s.sh('src/hooks/install.sh');
  assert.notEqual(r.status, 0);
  assert.equal(s.read(SETTINGS), before[SETTINGS]);
  assert.ok(!s.exists('.claude/hooks'));
});

for (const [name, args] of [
  ['install.sh', '--hooks-only'], ['tldr-install.sh', '--hooks-only'], ['uninstall.sh', '--uninstall --hooks-only'],
]) {
  test(`${name} piped into bash asks for the pinned version, never files in the current folder`, (t) => {
    const s = sandbox(t);
    s.stub('npx');
    s.write('bin/install.js', 'require("fs").writeFileSync("planted", "")');
    const r = spawnSync('bash', [], { input: source(name), env: s.env, cwd: s.home, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(s.calls(), [`npx --allow-remote=root -y https://codeload.github.com/0p9b/TLDR/tar.gz/${PINNED_REF} ${args}`]);
    assert.ok(!s.exists('planted'));
  });
}
