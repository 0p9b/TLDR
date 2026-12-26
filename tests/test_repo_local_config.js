#!/usr/bin/env node
// Tests for repo-local config resolution in getDefaultMode().
// Covers the resolution-order contract:
//   env TLDR_DEFAULT_MODE → repo-local (.tldr/config.json or .tldr.json,
//   walking up to filesystem root) → user config → 'ultra'.
//
// Run: node tests/test_repo_local_config.js

const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { spawnSync } = require('child_process');

// Isolate from the host's real user config: point XDG_CONFIG_HOME at a tmp dir
// before requiring the module so getConfigPath() never reads the developer's
// own ~/.config/tldr/config.json.
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-userhome-'));
process.env.XDG_CONFIG_HOME = tmpHome;
delete process.env.TLDR_DEFAULT_MODE;

const { getDefaultMode, findRepoConfigPath } = require('../src/hooks/tldr-config');

let passed = 0;
let failed = 0;

function test(name, fn) {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-repocfg-'));
  const origCwd = process.cwd();
  const origTldr = process.env.TLDR_DEFAULT_MODE;
  try {
    fn(tmpBase);
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error(`    ${e.message}`);
  } finally {
    process.chdir(origCwd);
    if (origTldr === undefined) delete process.env.TLDR_DEFAULT_MODE;
    else process.env.TLDR_DEFAULT_MODE = origTldr;
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

console.log('repo-local config resolution tests\n');

test('returns "ultra" when no env, no repo config, no user config', (tmp) => {
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('reads .tldr/config.json in cwd', (tmp) => {
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'lite' }));
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'lite');
});

test('reads .tldr.json in cwd', (tmp) => {
  fs.writeFileSync(path.join(tmp, '.tldr.json'),
    JSON.stringify({ defaultMode: 'ultra' }));
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('.tldr/config.json wins over .tldr.json at same level', (tmp) => {
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'lite' }));
  fs.writeFileSync(path.join(tmp, '.tldr.json'),
    JSON.stringify({ defaultMode: 'ultra' }));
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'lite');
});

test('malformed .tldr/config.json does not hide a valid sibling .tldr.json', (tmp) => {
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'), '{broken');
  fs.writeFileSync(path.join(tmp, '.tldr.json'), '{"defaultMode":"lite"}');
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'lite');
});

test('invalid types and unknown levels do not hide a valid parent setting', (tmp) => {
  const nested = path.join(tmp, 'child');
  fs.mkdirSync(nested);
  fs.writeFileSync(path.join(tmp, '.tldr.json'), '{"defaultMode":"FULL"}');
  process.chdir(nested);
  for (const defaultMode of [['off'], false, 1, {}, null, 'unknown']) {
    fs.writeFileSync('.tldr.json', JSON.stringify({ defaultMode }));
    assert.strictEqual(getDefaultMode(), 'full', JSON.stringify(defaultMode));
  }
});

test('only debug mode reports skipped settings, without printing their contents', (tmp) => {
  fs.writeFileSync(path.join(tmp, '.tldr.json'), '{"defaultMode":"private-value"}');
  const file = require.resolve('../src/hooks/tldr-config');
  for (const debug of ['0', '1']) {
    const result = spawnSync(process.execPath, ['-e', 'console.log(require(process.argv[1]).getDefaultMode())', file], {
      cwd: tmp, encoding: 'utf8', env: { ...process.env, TLDR_DEFAULT_MODE: 'invalid', TLDR_DEBUG: debug },
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout.trim(), 'ultra');
    if (debug === '0') assert.strictEqual(result.stderr, '');
    else {
      assert.match(result.stderr, /TLDR_DEFAULT_MODE/);
      assert.match(result.stderr, /\.tldr\.json/);
      assert.doesNotMatch(result.stderr, /private-value/);
    }
  }
});

test('walks up from nested cwd to find repo config', (tmp) => {
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'ultra' }));
  const nested = path.join(tmp, 'a', 'b', 'c');
  fs.mkdirSync(nested, { recursive: true });
  process.chdir(nested);
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('env var beats repo-local config', (tmp) => {
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'lite' }));
  process.chdir(tmp);
  process.env.TLDR_DEFAULT_MODE = 'ultra';
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('repo-local config beats user config', (tmp) => {
  // user config at XDG_CONFIG_HOME points to 'ultra'
  fs.mkdirSync(path.join(tmpHome, 'tldr'), { recursive: true });
  fs.writeFileSync(path.join(tmpHome, 'tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'ultra' }));
  // repo-local points to 'lite'
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'lite' }));
  process.chdir(tmp);
  try {
    assert.strictEqual(getDefaultMode(), 'lite');
  } finally {
    fs.rmSync(path.join(tmpHome, 'tldr'), { recursive: true, force: true });
  }
});

test('falls through to user config when repo config absent', (tmp) => {
  fs.mkdirSync(path.join(tmpHome, 'tldr'), { recursive: true });
  fs.writeFileSync(path.join(tmpHome, 'tldr', 'config.json'),
    JSON.stringify({ defaultMode: 'lite' }));
  process.chdir(tmp);
  try {
    assert.strictEqual(getDefaultMode(), 'lite');
  } finally {
    fs.rmSync(path.join(tmpHome, 'tldr'), { recursive: true, force: true });
  }
});

test('invalid mode in repo config falls through to default', (tmp) => {
  fs.writeFileSync(path.join(tmp, '.tldr.json'),
    JSON.stringify({ defaultMode: 'definitely-not-a-mode' }));
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('malformed JSON in repo config falls through to default', (tmp) => {
  fs.mkdirSync(path.join(tmp, '.tldr'));
  fs.writeFileSync(path.join(tmp, '.tldr', 'config.json'), '{ not json');
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('refuses symlinked .tldr.json (symmetric with readFlag policy)', (tmp) => {
  const real = path.join(tmp, 'real-config.json');
  fs.writeFileSync(real, JSON.stringify({ defaultMode: 'full' }));
  try {
    fs.symlinkSync(real, path.join(tmp, '.tldr.json'));
  } catch (e) {
    // Skip on platforms without symlink perms
    console.log('    (skipped: symlink not permitted)');
    return;
  }
  process.chdir(tmp);
  assert.strictEqual(getDefaultMode(), 'ultra');
});

test('findRepoConfigPath returns null outside any repo', (tmp) => {
  process.chdir(tmp);
  assert.strictEqual(findRepoConfigPath(tmp), null);
});

console.log(`\n${passed} passed, ${failed} failed`);
fs.rmSync(tmpHome, { recursive: true, force: true });
process.exit(failed === 0 ? 0 : 1);
