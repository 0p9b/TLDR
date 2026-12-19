// TLDR — opencode v2 plugin (plugin.js is the one for v1)
//
// opencode v2 loads every folder in ~/.config/opencode/plugins by itself, so
// this needs no entry in opencode.json. v2 dropped the v1 hooks; these replace
// them:
//   - session.hook('prompt'): look for "/tldr <level>" and "stop tldr"
//   - session.hook('context'): add the rules, before every request

import { openChats } from './chats.js';

export default {
  id: 'tldr',
  async setup(ctx) {
    const chats = openChats();
    const begun = new Map();

    // The first time a chat shows up here it is new, resumed, or a subagent's.
    // start() keeps the level of a resumed one.
    async function start(sessionId) {
      let parent;
      try { parent = (await ctx.session.get({ sessionID: sessionId }))?.parentID; } catch (e) { /* treat it as a chat of its own */ }
      // A subagent works for the chat that started it and takes its level.
      if (parent) chats.adopt({ sessionId, from: parent });
      else chats.start({ sessionId });
    }
    function begin(sessionId) {
      if (!begun.has(sessionId)) begun.set(sessionId, start(sessionId));
      return begun.get(sessionId);
    }

    await ctx.session.hook('prompt', async (input) => {
      await begin(input.sessionID);
      chats.prompt({ sessionId: input.sessionID, text: input.prompt?.text });
    });

    await ctx.session.hook('context', async (input) => {
      await begin(input.sessionID);
      const text = chats.system({
        sessionId: input.sessionID,
        systemPrompt: input.system.map((part) => part.text).join('\n'),
      });
      if (text) input.system.push({ type: 'text', text });
    });
  },
};
