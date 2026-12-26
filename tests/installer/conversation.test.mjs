// One conversation, played through every agent that can follow a level change:
// the Claude-style hooks, both opencode plugins and the Pi extension. Whatever the
// agent, the model must see the same level at the same point.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/sandbox.mjs';

const require = createRequire(import.meta.url);
const activate = require('../../src/hooks/tldr-activate.js');
const tracker = require('../../src/hooks/tldr-mode-tracker.js');
const plugin = (name) => import(path.join(ROOT, 'src', 'plugins', name));

// The last TLDR instruction in a text is the one that counts.
const levelIn = (text) => {
  const all = [...text.matchAll(/TLDR MODE (?:ACTIVE — level: ([\w-]+)|OFF)/g)];
  return all.length ? all.at(-1)[1] || 'off' : 'off';
};

// Each agent: start(chat, source), say(chat, text) -> level the model sees, and
// restart() for "the agent was closed and opened again".
const AGENTS = {
  // What the hooks print stays in the chat; compaction and a restart lose it.
  'Claude hooks': (dir) => {
    const seen = {};
    return {
      start(chat, source) {
        seen[chat] = activate.run({ argv: [`--config-dir=${dir}`], env: {}, input: { session_id: chat, source } });
      },
      say(chat, prompt) {
        const out = tracker.run({ session_id: chat, prompt }, { dir });
        seen[chat] += `\n${out ? out.hookSpecificOutput.additionalContext : ''}`;
        return levelIn(seen[chat]);
      },
      restart() {},
    };
  },

  opencode: async (dir) => {
    process.env.XDG_CONFIG_HOME = path.dirname(dir);
    const { TldrPlugin } = await plugin('tldr-opencode/plugin.js');
    let hooks = await TldrPlugin({});
    return {
      async start(chat, source) {
        if (source === 'startup') await hooks.event({ event: { type: 'session.created', properties: { info: { id: chat } } } });
      },
      async say(chat, text) {
        await hooks['chat.message']({ sessionID: chat }, { parts: [{ type: 'text', text }] });
        const out = { system: ['You are opencode.'] };
        await hooks['experimental.chat.system.transform']({ sessionID: chat }, out);
        return levelIn(out.system.join('\n'));
      },
      async restart() { hooks = await TldrPlugin({}); },
    };
  },

  'opencode v2': async (dir) => {
    process.env.XDG_CONFIG_HOME = path.dirname(dir);
    const { default: v2 } = await plugin('tldr-opencode/index.js');
    let hooks;
    const load = async () => {
      hooks = {};
      await v2.setup({ session: {
        get: async ({ sessionID }) => ({ id: sessionID, parentID: sessionID.startsWith('sub-') ? sessionID.slice(4) : undefined }),
        hook: async (name, fn) => { hooks[name] = fn; return { dispose() {} }; },
      } });
    };
    await load();
    const request = async (chat) => {
      const input = { sessionID: chat, system: [{ type: 'text', text: 'You are opencode.' }], messages: [] };
      await hooks.context(input);
      return levelIn(input.system.map(p => p.text).join('\n'));
    };
    return {
      start() {}, // v2 tells a plugin about a chat with its first message
      async say(chat, text) {
        await hooks.prompt({ sessionID: chat, messageID: 'm', prompt: { text }, delivery: 'queue' });
        return request(chat);
      },
      request,
      restart: load,
    };
  },

  Pi: async (dir) => {
    process.env.TLDR_CONFIG_DIR = dir;
    const { default: extension } = await plugin('tldr-pi/index.js');
    const on = {};
    let command;
    const load = () => extension({ on: (e, h) => { on[e] = h; }, registerCommand: (n, c) => { command = c.handler; } });
    load();
    const ctx = (chat) => ({ sessionManager: { getSessionId: () => chat }, ui: { notify() {} } });
    return {
      start: (chat, source) => (source === 'compact' ? null : on.session_start({ reason: source === 'startup' ? 'new' : source }, ctx(chat))),
      async say(chat, text) {
        if (text === '/tldr' || text.startsWith('/tldr ')) await command(text.slice(6), ctx(chat));
        else await on.input({ text, source: 'interactive' }, ctx(chat));
        const out = await on.before_agent_start({ systemPrompt: 'You are Pi.' }, ctx(chat));
        return levelIn(out ? out.systemPrompt : '');
      },
      restart: load,
    };
  },
};

for (const [name, open] of Object.entries(AGENTS)) {
  test(`${name}: each chat keeps its own level`, async (t) => {
    const saved = { ...process.env };
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-talk-'));
    const dir = path.join(root, 'opencode');
    fs.mkdirSync(dir);
    t.after(() => { process.env = saved; fs.rmSync(root, { recursive: true, force: true }); });
    process.env.TLDR_DEFAULT_MODE = 'full';
    delete process.env.TLDR_CONFIG_DIR;
    const agent = await open(dir);

    await agent.start('one', 'startup');
    assert.equal(await agent.say('one', 'hello'), 'full', 'a new chat starts at the default');
    assert.equal(await agent.say('one', '/tldr ultra'), 'ultra');
    assert.equal(await agent.say('one', 'what is a mutex?'), 'ultra', 'it holds');

    await agent.start('one', 'compact');
    assert.equal(await agent.say('one', 'go on'), 'ultra', 'compaction keeps it');

    await agent.start('two', 'startup');
    assert.equal(await agent.say('two', 'hello'), 'full', 'another new chat starts at the default');
    assert.equal(await agent.say('one', 'go on'), 'ultra', 'and does not change the first');

    assert.equal(await agent.say('one', 'stop tldr'), 'off');
    assert.equal(await agent.say('one', 'TLDR mode is broken'), 'off', 'mentioning the mode does not turn it back on');
    assert.equal(await agent.say('one', 'go on'), 'off');
    assert.equal(await agent.say('two', 'go on'), 'full', 'off in one chat only');

    await agent.restart();
    await agent.start('one', 'resume');
    assert.equal(await agent.say('one', 'back again'), 'off', 'resuming keeps "off"');
    await agent.start('two', 'resume');
    assert.equal(await agent.say('two', '/tldr lite'), 'lite');

    // Only opencode v2 says which chat started a subagent this way; v1 and Pi
    // are covered in their own tests.
    if (agent.request) assert.equal(await agent.request('sub-two'), 'lite', "a subagent takes its parent's level");

    process.env.TLDR_DEFAULT_MODE = 'off';
    await agent.start('three', 'startup');
    assert.equal(await agent.say('three', 'How do I activate TLDR?'), 'off');
    assert.equal(await agent.say('three', '/tldr'), 'ultra');
    assert.equal(await agent.say('three', 'Example: stop tldr'), 'ultra');
    await agent.start('four', 'startup');
    assert.equal(await agent.say('four', 'hello'), 'off', 'activation did not change the default');
    assert.equal(await agent.say('four', 'Can you activate TLDR?'), 'ultra');
  });
}
