// What npx gets is the npm package, not a clone. A file the installer reads but
// package.json does not ship only fails there, so run the packed copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { INSTALLER, ROOT, sandbox } from '../lib/sandbox.mjs';

const { PROVIDERS } = createRequire(import.meta.url)('../../bin/lib/providers.js');
const FILE_AGENTS = PROVIDERS.filter(p => p.native || ['claude', 'opencode', 'openclaw', 'hermes'].includes(p.id));

function unpack(box) {
  fs.mkdirSync(box.p('.pkg'));
  const pack = spawnSync('npm', ['pack', '--silent', '--pack-destination', box.p('.pkg')], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(pack.status, 0, pack.stderr);
  const [tgz] = fs.readdirSync(box.p('.pkg'));
  const tar = spawnSync('tar', ['-xzf', box.p('.pkg', tgz), '-C', box.p('.pkg')], { encoding: 'utf8' });
  assert.equal(tar.status, 0, tar.stderr);
  return box.p('.pkg', 'package', 'bin', 'install.js');
}

test('the npm package installs, reports and uninstalls every agent like a clone does', (t) => {
  const installed = {};
  for (const from of ['clone', 'package']) {
    const box = sandbox(t);
    box.stub('pi');
    fs.mkdirSync(box.p('.openclaw/workspace'), { recursive: true });
    const installer = from === 'clone' ? INSTALLER : unpack(box);
    // `--` first, as some npx versions pass it on.
    const run = (...args) => spawnSync(process.execPath, [installer, '--', ...args], { env: box.env, cwd: box.home, encoding: 'utf8' });
    const files = () => Object.keys(box.snapshot()).filter(f => !f.startsWith('.pkg/') && !f.endsWith('.bak')).sort();

    const on = run('--only', FILE_AGENTS.map(p => p.id).join(','), '--with-hooks', '--non-interactive');
    assert.equal(on.status, 0, on.stdout + on.stderr);
    installed[from] = files();

    const status = run('status');
    assert.equal(status.status, 0, status.stdout + status.stderr);
    for (const p of FILE_AGENTS) assert.match(status.stdout, new RegExp(`${p.label.replace(/[()]/g, '\\$&')} +up to date\n`));

    const off = run('uninstall');
    assert.equal(off.status, 0, off.stdout + off.stderr);
    assert.deepEqual(files(), []);
  }
  assert.ok(installed.clone.length > FILE_AGENTS.length);
  assert.deepEqual(installed.package, installed.clone);
});
