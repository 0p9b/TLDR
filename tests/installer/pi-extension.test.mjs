import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Sandbox the mode flag so tests never touch the repo's own src/.tldr-active.
const flagDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-pi-flag-'));
process.env.TLDR_CONFIG_DIR = flagDir;
// The default level comes from the user's config, so point that at an empty folder too.
process.env.XDG_CONFIG_HOME = flagDir;
delete process.env.TLDR_DEFAULT_MODE;
const extUrl = new URL('../../src/plugins/tldr-pi/index.js', import.meta.url).href;

// Minimal stand-in for Pi's ExtensionAPI: record what the extension registers.
function load(ext) {
  const reg = { on: {}, cmds: {} };
  ext({ registerCommand: (n, o) => { reg.cmds[n] = o; }, on: (e, h) => { reg.on[e] = h; } });
  return reg;
}

test('registers the /tldr command and the three events it needs', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  assert.deepEqual(Object.keys(reg.cmds), ['tldr']);
  for (const ev of ['input', 'session_start', 'before_agent_start']) {
    assert.equal(typeof reg.on[ev], 'function', `missing handler: ${ev}`);
  }
});

test('before_agent_start appends the ruleset without clobbering the base prompt', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  const out = await reg.on.before_agent_start({ systemPrompt: 'BASE PROMPT' });
  assert.ok(out.systemPrompt.startsWith('BASE PROMPT'), 'base prompt preserved');
  assert.match(out.systemPrompt, /TLDR MODE ACTIVE/);
});

test('a missing/empty systemPrompt does not yield the literal "undefined"', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  const out = await reg.on.before_agent_start({});
  assert.ok(!out.systemPrompt.includes('undefined'));
  assert.match(out.systemPrompt, /^TLDR MODE ACTIVE/);
});

test('/tldr <level> switches the injected intensity', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  await reg.cmds.tldr.handler('ultra', { ui: { notify() {} } });
  const out = await reg.on.before_agent_start({ systemPrompt: '' });
  assert.match(out.systemPrompt, /^TLDR MODE ACTIVE — level: ultra/);
  assert.match(out.systemPrompt, /bare fragments/, "ultra's own rules");
  assert.doesNotMatch(out.systemPrompt, /normal grammar/, "no other level's rules");
});

test('an unknown mode is rejected and leaves the active mode alone', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  const notes = [];
  await reg.cmds.tldr.handler('bogus', { ui: { notify: (m, lvl) => notes.push([m, lvl]) } });
  assert.match(notes[0][0], /unknown mode/);
  assert.equal(notes[0][1], 'error');
  const out = await reg.on.before_agent_start({ systemPrompt: '' });
  assert.match(out.systemPrompt, /TLDR MODE ACTIVE/, 'still active after a bad arg');
});

test('"stop tldr" suppresses injection entirely', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  await reg.on.input({ text: 'stop tldr' });
  assert.equal(await reg.on.before_agent_start({ systemPrompt: 'X' }), undefined);
});

test('extension-sourced input never triggers deactivation (no feedback loop)', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  await reg.on.input({ text: 'stop tldr', source: 'extension' });
  const out = await reg.on.before_agent_start({ systemPrompt: '' });
  assert.match(out.systemPrompt, /TLDR MODE ACTIVE/);
});

test('"stop tldr" removes the mode flag; a level writes it again', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  const flag = path.join(flagDir, '.tldr-active');
  await reg.cmds.tldr.handler('ultra', { ui: { notify() {} } });
  assert.equal(fs.readFileSync(flag, 'utf8'), 'ultra');
  await reg.on.input({ text: 'stop tldr' });
  assert.equal(fs.existsSync(flag), false, 'flag deleted on off');
});

test('loading without the shared modules fails loudly', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-pi-bare-'));
  fs.writeFileSync(path.join(dir, 'index.js'), fs.readFileSync(new URL(extUrl), 'utf8'));
  await assert.rejects(import(new URL(`file://${dir}/index.js`).href), /shared module tldr-config\.js not found/);
});

test('session_start writes the flag so it matches the injected mode', async () => {
  const { default: ext } = await import(extUrl);
  const flag = path.join(flagDir, '.tldr-active');
  fs.writeFileSync(flag, 'full');
  const reg = load(ext);
  await reg.on.session_start({}, { ui: { notify() {} } });
  const out = await reg.on.before_agent_start({ systemPrompt: '' });
  assert.match(out.systemPrompt, /TLDR MODE ACTIVE — level: ultra/);
  assert.equal(fs.readFileSync(flag, 'utf8'), 'ultra');
});


test('injects a short reminder when the prompt already carries the same level (AGENTS.md copy)', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  const header = (await reg.on.before_agent_start({})).systemPrompt.split('\n')[0];
  const same = await reg.on.before_agent_start({ systemPrompt: `BASE\n${header}\nrules` });
  assert.match(same.systemPrompt, /TLDR MODE ACTIVE \(ultra\)\./);
  assert.equal((same.systemPrompt.match(/TLDR MODE ACTIVE — level:/g) || []).length, 1, 'no duplicate full rules');
  const other = await reg.on.before_agent_start({ systemPrompt: 'BASE\nTLDR MODE ACTIVE — level: some-other-level' });
  assert.match(other.systemPrompt, new RegExp(header));
});

test('with systemPromptOptions the rules go in a section and no prompt is returned', async () => {
  const { default: ext } = await import(extUrl);
  const reg = load(ext);
  const options = { sections: { skills: 'KEPT' } };
  assert.equal(await reg.on.before_agent_start({ systemPrompt: 'BASE', systemPromptOptions: options }), undefined);
  assert.match(options.sections.tldr, /^TLDR MODE ACTIVE — level:/);
  assert.equal(options.sections.skills, 'KEPT', "another extension's section survives");

  // The next turn's prompt holds our own section: that is not a rules file's copy.
  const next = { sections: { tldr: options.sections.tldr } };
  await reg.on.before_agent_start({ systemPrompt: `BASE\n<tldr>\n${options.sections.tldr}\n</tldr>`, systemPromptOptions: next });
  assert.match(next.sections.tldr, /^TLDR MODE ACTIVE — level:/, 'still there on the second turn');

  // A rules file with the same level: short recency reminder in section, not duplicate full rules.
  const copy = { sections: {} };
  await reg.on.before_agent_start({ systemPrompt: `BASE\n${options.sections.tldr}`, systemPromptOptions: copy });
  assert.match(copy.sections.tldr, /^TLDR MODE ACTIVE \(ultra\)\./);

  await reg.on.input({ text: 'stop tldr' });
  const off = { sections: { tldr: options.sections.tldr } };
  await reg.on.before_agent_start({ systemPrompt: 'BASE', systemPromptOptions: off });
  assert.equal('tldr' in off.sections, false, 'the section goes when TLDR is off');
});
