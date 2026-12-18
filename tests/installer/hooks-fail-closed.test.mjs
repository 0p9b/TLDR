// Hooks downloaded from a release are checked against its SHA-256 manifest.
// When that can't be done, nothing is installed and settings.json stays as it is.
// Runs a copy of bin/ with no sibling src/, so hooks come from the "network"; a
// preload stubs global fetch to serve src/hooks, optionally tampered with or
// without a manifest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOKS_SRC = path.join(ROOT, 'src', 'hooks');

function runNode(mode) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-fcn-'));
  fs.cpSync(path.join(ROOT, 'bin'), path.join(tmp, 'bin'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(tmp, 'package.json'));
  fs.writeFileSync(path.join(tmp, 'stub.cjs'), `
    const fs = require('fs'), path = require('path');
    const dir = ${JSON.stringify(HOOKS_SRC)}, mode = ${JSON.stringify(mode)};
    global.fetch = async (url) => {
      const name = path.basename(new URL(url).pathname);
      if (name === 'checksums.sha256' && mode === 'nomanifest') return { status: 404, ok: false, headers: new Map() };
      const p = path.join(dir, name);
      if (!fs.existsSync(p)) return { status: 404, ok: false, headers: new Map() };
      let buf = fs.readFileSync(p);
      if (mode === 'tamper' && name === 'tldr-config.js') buf = Buffer.concat([buf, Buffer.from('\\n// evil\\n')]);
      return { status: 200, ok: true, headers: new Map(), body: (async function* () { yield buf; })() };
    };
  `);
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home);
  const cfg = path.join(home, '.claude');
  const r = spawnSync(process.execPath, ['--require', path.join(tmp, 'stub.cjs'), path.join(tmp, 'bin', 'install.js'),
    '--only', 'claude', '--with-hooks', '--non-interactive'], {
    env: { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: cfg, XDG_CONFIG_HOME: path.join(home, '.config'), NO_COLOR: '1', PATH: '/usr/bin:/bin' },
    encoding: 'utf8',
  });
  return { tmp, cfg, out: r.stdout + r.stderr };
}

test('node installer: verified download installs hooks', () => {
  const { tmp, cfg, out } = runNode('ok');
  try { assert.ok(fs.existsSync(path.join(cfg, 'hooks', 'tldr', 'tldr-activate.js')), out); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('node installer: missing manifest refuses to wire hooks', () => {
  const { tmp, cfg, out } = runNode('nomanifest');
  try {
    assert.match(out, /integrity manifest unavailable/);
    assert.ok(!fs.existsSync(path.join(cfg, 'hooks')));
    assert.ok(!fs.existsSync(path.join(cfg, 'settings.json')));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('node installer: tampered hook refuses to install it', () => {
  const { tmp, cfg, out } = runNode('tamper');
  try {
    assert.match(out, /integrity check failed for tldr-config\.js/);
    assert.ok(!fs.existsSync(path.join(cfg, 'hooks')));
    assert.ok(!fs.existsSync(path.join(cfg, 'settings.json')));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
