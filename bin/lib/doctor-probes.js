'use strict';
// Runs an installed JS module (Pi extension, opencode plugin) in a child node
// process with a throwaway config dir, so doctor can tell a broken install
// from a healthy one without writing to the agent folder. Each child prints
// one JSON line: { text } with what it injected, or { error }.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const TIMEOUT = 3000;

const PI = `
const mod = await import(process.env.TLDR_PROBE_FILE);
if (typeof mod.default !== 'function') throw new Error('no default export function');
const cmds = [];
const handlers = {};
await mod.default({
  registerCommand(name) { cmds.push(name); },
  on(event, fn) { (handlers[event] ||= []).push(fn); },
});
if (!cmds.includes('tldr')) throw new Error("registerCommand('tldr') was not called");
const event = { systemPrompt: '', systemPromptOptions: { sections: {} } };
for (const fn of handlers.before_agent_start || []) await fn(event, {});
process.stdout.write(JSON.stringify({ text: event.systemPromptOptions.sections.tldr || '' }));
`;

const OPENCODE_V2 = `
const mod = await import(process.env.TLDR_PROBE_FILE);
const plugin = mod.default;
if (!plugin || typeof plugin.setup !== 'function') throw new Error('no default export with setup()');
const hooks = {};
await plugin.setup({
  session: { get: async () => null, hook: async (name, fn) => { hooks[name] = fn; } },
});
if (typeof hooks.context !== 'function') throw new Error('context hook was not registered');
const input = { sessionID: 'doctor', system: [] };
await hooks.context(input);
process.stdout.write(JSON.stringify({ text: input.system.map((p) => (p && p.text) || '').join('\\n') }));
`;

const OPENCODE_V1 = `
const mod = await import(process.env.TLDR_PROBE_FILE);
const factory = mod.TldrPlugin || mod.default;
if (typeof factory !== 'function') throw new Error('no TldrPlugin export');
const hooks = await factory({});
const fn = hooks && hooks['experimental.chat.system.transform'];
if (typeof fn !== 'function') throw new Error('system transform hook missing');
const output = { system: [] };
await fn({ sessionID: 'doctor' }, output);
process.stdout.write(JSON.stringify({ text: output.system.join('\\n') }));
`;

// Returns { ok: true, text } or { ok: false, detail }.
function runProbe(script, file, envName, mode) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-doctor-'));
  try {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      timeout: TIMEOUT,
      // The parent already resolved the default level; hand it to the child so
      // a user config file it cannot see does not change the answer.
      env: { ...process.env, [envName]: tmp, TLDR_DEFAULT_MODE: mode, TLDR_PROBE_FILE: pathToFileURL(file).href },
    });
    if (r.error && r.error.code === 'ETIMEDOUT') return { ok: false, detail: 'timed out after 3s' };
    if (r.error) return { ok: false, detail: `could not run: ${r.error.message}` };
    const lines = (r.stderr || '').trim().split('\n').filter(Boolean);
    const err = lines.find((l) => /^\w*Error\b/.test(l)) || lines.find((l) => /Error\b/.test(l)) || lines[0] || '';
    if (r.status !== 0) return { ok: false, detail: `exited ${r.status}${err ? `: ${err}` : ''}` };
    try {
      const out = JSON.parse(r.stdout);
      if (out && typeof out.text === 'string') return { ok: true, text: out.text };
    } catch (_) { /* fall through */ }
    return { ok: false, detail: `unexpected output: ${String(r.stdout || '').trim().slice(0, 60)}` };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const probePi = (file, mode) => runProbe(PI, file, 'TLDR_CONFIG_DIR', mode);
const probeOpencodeV2 = (file, mode) => runProbe(OPENCODE_V2, file, 'XDG_CONFIG_HOME', mode);
const probeOpencodeV1 = (file, mode) => runProbe(OPENCODE_V1, file, 'XDG_CONFIG_HOME', mode);

module.exports = { probePi, probeOpencodeV1, probeOpencodeV2, TIMEOUT };
