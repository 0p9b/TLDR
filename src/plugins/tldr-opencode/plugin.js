// TLDR — opencode v1 plugin (index.js is the one for v2)
//
// Tracks the TLDR level of every chat and adds that level's rules to the system
// prompt. The level logic is shared with the other agents (tldr-session.js);
// this file only maps opencode's hooks onto it:
//   - event (event.type === 'session.created'): a new chat starts
//   - chat.message: look for "/tldr <level>" and "stop tldr"
//   - experimental.chat.system.transform: add the rules, before every request
//
// opencode has no 'session.created' or 'tui.prompt.append' hook keys; those are
// event types, delivered through the single `event` handler.
//
// Installed layout:
//   ~/.config/opencode/plugins/tldr/
//   ├── package.json
//   ├── plugin.js              ← this file, named in opencode.json
//   ├── index.js               ← for opencode v2
//   ├── chats.js               ← what the two share
//   └── tldr-*.cjs             ← copies of src/hooks/tldr-{session,config,ruleset}.js
//
// The default level's rules are also in ~/.config/opencode/AGENTS.md, so they
// hold even if this plugin doesn't load. They are not added a second time.

import { openChats } from './chats.js';

export const TldrPlugin = async (_ctx) => {
  const session = openChats();
  // `opencode run` creates its chat before plugins receive events, so the
  // default level has to be in place already.
  session.start();

  // Older opencode versions don't say which chat a request belongs to; the one
  // that last got a message is the best guess.
  let lastChat;

  return {
    event: async ({ event } = {}) => {
      if (event?.type !== 'session.created') return;
      const info = event.properties?.info || {};
      // A subagent works for the chat that started it and takes its level.
      if (info.parentID) session.adopt({ sessionId: info.id, from: info.parentID });
      else session.start({ sessionId: info.id, source: 'startup' });
    },

    // The return value is ignored; what matters is the recorded level.
    'chat.message': async (input, output) => {
      lastChat = input?.sessionID || lastChat;
      for (const part of output?.parts || []) {
        if (part?.type === 'text' && part.text) session.prompt({ sessionId: lastChat, text: part.text });
      }
    },

    // opencode expects output.system (a string[]) to be changed in place.
    'experimental.chat.system.transform': async (input, output) => {
      if (!Array.isArray(output?.system)) return;
      const text = session.system({
        sessionId: input?.sessionID || lastChat,
        systemPrompt: output.system.join('\n'),
      });
      if (text) output.system.push(text);
    },
  };
};

export default TldrPlugin;
