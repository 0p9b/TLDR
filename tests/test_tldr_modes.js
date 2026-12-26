#!/usr/bin/env node
// Table-driven tests for parseModeChange (tldr-config.js): the one place that
// turns a user prompt into a mode change for the Claude hook, the opencode
// plugin and the Pi extension.
//
// Run: node tests/test_tldr_modes.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseModeChange } = require('../src/hooks/tldr-config');

const SET = (mode) => ({ action: 'set', mode });
const CLEAR = { action: 'clear' };

// TLDR_DEFAULT_MODE pins the "configured default" so rows are deterministic.
// An empty config folder keeps the user's own default level out of the fallback rows.
process.env.XDG_CONFIG_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-modes-'));
process.on('exit', () => fs.rmSync(process.env.XDG_CONFIG_HOME, { recursive: true, force: true }));
process.env.TLDR_DEFAULT_MODE = 'full';

const rows = [
  // ordinary prompts that merely mention tldr must not flip the mode
  ['let us start the tldr docs review',               undefined, null],
  ['can you start a tldr-style summary of the logs',  undefined, null],
  ['please activate tldr mode',                       undefined, SET('full')],
  ['start tldr',                                      undefined, SET('full')],
  // slash command
  ['/tldr',                    undefined,            SET('full')],
  ['/tldr ultra',              undefined,            SET('ultra')],
  ['/tldr lite',               undefined,            SET('lite')],
  ['/tldr full',               undefined,            SET('full')],
  ['/tldr off',                undefined,            CLEAR],
  ['/tldr stop',               undefined,            CLEAR],
  ['/tldr disable',            undefined,            CLEAR],
  ['/tldr bogus',              undefined,            null],
  ['/tldr ;',                  undefined,            null],
  ['/tldr commit',             undefined,            null],  // independent modes are not /tldr args
  ['/tldr tldr',               undefined,            null],  // only the opencode template maps this
  ['/tldr:tldr ultra',         undefined,            SET('ultra')],
  ['/TLDR ULTRA',              undefined,            SET('ultra')],
  ['/tldr lite and explain how to stop tldr', undefined, SET('lite')],
  ['/tldr full\nstop tldr',    undefined,            SET('full')],
  ['/tldr bogus; stop tldr',   undefined,            null],
  ['$tldr lite; stop tldr',    undefined,            SET('lite')],
  // Codex: it rejects an unknown slash command and calls a skill with "$"
  ['$tldr ultra',              undefined,            SET('ultra')],
  ['$tldr',                    undefined,            SET('full')],
  ['$tldr off',                undefined,            CLEAR],
  ['$tldr bogus',              undefined,            null],
  ['$tldrx ultra',             undefined,            null],
  // a level named without the slash, as the whole message
  ['tldr ultra',               undefined,            SET('ultra')],
  ['TLDR mode lite.',          undefined,            SET('lite')],
  ['tldr mode',                undefined,            SET('full')],
  ['tldr mode, answer briefly', undefined,           SET('full')],
  ['tldr on',                  undefined,            SET('full')],
  ['please turn tldr mode on', undefined,            SET('full')],
  ['tldr mode ful',            undefined,            null],
  ['TLDR mode is broken',      undefined,            null],
  ['tldr on this machine is slow', undefined,        null],
  ['debug tldr mode on Windows', undefined,          null],
  ['tldr full report of the logs', undefined,        null],
  ['tldr this thread',         undefined,            null],
  // natural language
  ['activate tldr',            undefined,            SET('full')],
  ['Can you activate TLDR?',   undefined,            SET('full')],
  ['Could you please stop TLDR?', undefined,         CLEAR],
  ['How do I activate TLDR?',  undefined,            null],
  ['Why would you disable TLDR?', undefined,         null],
  ['Can you explain how to activate TLDR?', undefined, null],
  ['I cannot activate TLDR',   undefined,            null],
  ['Do not enable tldr',       undefined,            null],
  ['Example: stop tldr',       undefined,            null],
  ['Example. Please stop TLDR.', undefined,          null],
  ['Can you activate TLDR, or is it broken?', undefined, null],
  ['Please activate TLDR?',    undefined,            SET('full')],
  ['Try this: please activate tldr', undefined,      null],
  ['Explain "please stop tldr and wait"', undefined, null],
  ['`stop tldr`',              undefined,            null],
  ['```text\nstop tldr\n```',  undefined,            null],
  ['> please stop tldr',       undefined,            null],
  ['tldr mode?',               undefined,            null],
  ['normal mode?',             undefined,            null],
  ['activate tldr or disable tldr?', undefined,      null],
  ['talk like TLDR please',    undefined,            SET('full')],
  ['turn on tldr mode',        undefined,            SET('full')],
  ['stop tldr',                undefined,            CLEAR],
  ['please deactivate tldr',   undefined,            CLEAR],
  ['normal mode',              undefined,            CLEAR],
  ['what is normal mode in vim?', undefined,         null],
  ['normal mode in vim ignores my mapping', undefined, null],
  ['stop tldr and explain it in detail', undefined,  CLEAR],
  ['That is too short. Please turn off TLDR mode.', undefined, CLEAR],
  ['ok, turn tldr off',        undefined,            CLEAR],
  ['stop\ntldr',               undefined,            CLEAR],
  ['tldr off',                 undefined,            CLEAR],
  ['stop after one reply, the tldr install is slow', undefined, null],
  ['how do i disable tldr in claude settings?', undefined, null],
  ['disable the tldr plugin in opencode.json', undefined, null],
  ['stop the server, then read tldr.md', undefined,  null],
  ['why does tldr stop after a resume?', undefined,  null],
  ['stop talking like tldr',   undefined,            CLEAR],   // deactivation beats activation
  ['hello there',              undefined,            null],
  ['',                         undefined,            null],
  [undefined,                  undefined,            null],
  // opencode: wrapped quotes (non-interactive `run`)
  ['"/tldr ultra"',            { unwrapQuotes: true }, SET('ultra')],
  ['"/tldr ultra"',            undefined,            null],
  ['`/tldr off`',              { unwrapQuotes: true }, null],
  // opencode: expanded command template
  ['The user ran /tldr with: "ultra"\nstop tldr normal mode', { commandTemplate: true }, SET('ultra')],
  ['The user ran /tldr with: "off"',  { commandTemplate: true }, CLEAR],
  ['The user ran /tldr with: "tldr"', { commandTemplate: true }, null],
  ['The user ran /tldr with: "lite"', { commandTemplate: true }, SET('lite')],
  ['The user ran /tldr with: ""', { commandTemplate: true }, SET('full')],
  ['The user ran /tldr with: "nope"', { commandTemplate: true }, null],
  ['The user ran /tldr with: ""off""', { commandTemplate: true }, null],
];

let passed = 0;
let failed = 0;
for (const [prompt, opts, want] of rows) {
  const label = `${JSON.stringify(prompt)} ${opts ? JSON.stringify(opts) : ''}`.trim();
  try {
    assert.deepStrictEqual(parseModeChange(prompt, opts), want);
    passed++;
    console.log(`  ✓ ${label}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${label}\n    ${e.message.split('\n').slice(0, 6).join('\n    ')}`);
  }
}

// Default off is a startup preference, not a ban on explicit activation.
process.env.TLDR_DEFAULT_MODE = 'off';
for (const prompt of ['/tldr', '/tldr:tldr', '$tldr', 'activate tldr', 'Can you activate TLDR?']) {
  try {
    assert.deepStrictEqual(parseModeChange(prompt), SET('ultra'));
    passed++;
    console.log(`  ✓ default=off ${JSON.stringify(prompt)}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ default=off ${JSON.stringify(prompt)}\n    ${e.message}`);
  }
}

// Removed modes fall back to ultra for a bare command or natural activation.
process.env.TLDR_DEFAULT_MODE = 'review';
for (const prompt of ['/tldr', 'activate tldr']) {
  try {
    assert.deepStrictEqual(parseModeChange(prompt), SET('ultra'));
    passed++;
    console.log(`  ✓ default=review ${JSON.stringify(prompt)} -> ultra`);
  } catch (e) {
    failed++;
    console.error(`  ✗ default=review ${JSON.stringify(prompt)}\n    ${e.message}`);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
