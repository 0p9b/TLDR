#!/usr/bin/env node
// In-process tests for tldr-mode-tracker.js run(): no child process, no stdin.
// Run: node tests/test_mode_tracker_run.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { run } = require('../src/hooks/tldr-mode-tracker');
const { readFlag } = require('../src/hooks/tldr-config');

process.env.TLDR_DEFAULT_MODE = 'full';
let passed = 0;
let failed = 0;

function test(name, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-run-'));
  try { fn(tmp); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n    ${e.message}`); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

const said = (out) => out.hookSpecificOutput.additionalContext;

test('/tldr ultra records the level and sends its rules once, then a reminder', (dir) => {
  assert.match(said(run({ prompt: '/tldr ultra' }, { dir })), /^TLDR MODE ACTIVE — level: ultra/);
  assert.strictEqual(readFlag(path.join(dir, '.tldr-active')), 'ultra');
  assert.match(said(run({ prompt: 'hi' }, { dir })), /^TLDR MODE ACTIVE \(ultra\)/);
});

test('stop tldr clears the flag, says so once, then stays silent', (dir) => {
  run({ prompt: '/tldr lite' }, { dir });
  assert.match(said(run({ prompt: 'stop tldr' }, { dir })), /^TLDR MODE OFF/);
  assert.strictEqual(fs.existsSync(path.join(dir, '.tldr-active')), false);
  assert.strictEqual(run({ prompt: 'hi' }, { dir }), null);
});

test('unknown /tldr arg leaves the flag alone', (dir) => {
  run({ prompt: '/tldr ultra' }, { dir });
  run({ prompt: '/tldr bogus' }, { dir });
  assert.strictEqual(readFlag(path.join(dir, '.tldr-active')), 'ultra');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
