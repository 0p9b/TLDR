// Detection probes in bin/lib/providers.js, run in a child with a throwaway
// HOME and an empty PATH so only the filesystem clauses can match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROVIDERS_JS = path.resolve(HERE, '..', '..', 'bin', 'lib', 'providers.js');

function detected(home, id) {
  const script = `
    const { PROVIDERS, isDetected } = require(${JSON.stringify(PROVIDERS_JS)});
    const p = PROVIDERS.find(x => x.id === ${JSON.stringify(id)});
    process.stdout.write(String(isDetected(p)));
  `;
  const r = spawnSync(process.execPath, ['-e', script], {
    env: { HOME: home, PATH: '/nonexistent', NO_COLOR: '1' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout === 'true';
}

function withHome(fn) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-detect-'));
  try { return fn(home); } finally { fs.rmSync(home, { recursive: true, force: true }); }
}

test('no provider is soft-only: every agent has a probe', () => {
  const { PROVIDERS } = require(PROVIDERS_JS);
  assert.deepEqual(PROVIDERS.filter(p => p.soft).map(p => p.id), []);
});

test('file: matches a regular file only, not a directory of the same name', () => withHome((home) => {
  fs.mkdirSync(path.join(home, '.rovodev', 'config.yml'), { recursive: true });
  assert.equal(detected(home, 'rovodev'), false, 'a directory must not satisfy file:');
  fs.rmSync(path.join(home, '.rovodev'), { recursive: true });
  fs.mkdirSync(path.join(home, '.rovodev'), { recursive: true });
  fs.writeFileSync(path.join(home, '.rovodev', 'config.yml'), 'x\n');
  assert.equal(detected(home, 'rovodev'), true);
}));

test('grok: bare ~/.grok does not match; the desktop marker does', () => withHome((home) => {
  fs.mkdirSync(path.join(home, '.grok'), { recursive: true });
  assert.equal(detected(home, 'grok'), false);
  fs.mkdirSync(path.join(home, '.grok', 'build-desktop'), { recursive: true });
  assert.equal(detected(home, 'grok'), true);
}));

test('omp and prime: agent subdir is the marker, not the bare parent', () => withHome((home) => {
  fs.mkdirSync(path.join(home, '.omp'), { recursive: true });
  fs.mkdirSync(path.join(home, '.prime'), { recursive: true });
  assert.equal(detected(home, 'omp'), false);
  assert.equal(detected(home, 'prime'), false);
  fs.mkdirSync(path.join(home, '.omp', 'agent'), { recursive: true });
  fs.mkdirSync(path.join(home, '.prime', 'agent'), { recursive: true });
  assert.equal(detected(home, 'omp'), true);
  assert.equal(detected(home, 'prime'), true);
}));

test('qoder: ~/.qoder/skills marks an install', () => withHome((home) => {
  fs.mkdirSync(path.join(home, '.qoder'), { recursive: true });
  assert.equal(detected(home, 'qoder'), false);
  fs.mkdirSync(path.join(home, '.qoder', 'skills'), { recursive: true });
  assert.equal(detected(home, 'qoder'), true);
}));

test('tabnine: settings.json in the agent dir marks an install', () => withHome((home) => {
  fs.mkdirSync(path.join(home, '.tabnine', 'agent'), { recursive: true });
  assert.equal(detected(home, 'tabnine'), false);
  fs.writeFileSync(path.join(home, '.tabnine', 'agent', 'settings.json'), '{}\n');
  assert.equal(detected(home, 'tabnine'), true);
}));
