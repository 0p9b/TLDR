'use strict';

// Which TLDR level each chat is at, and what to tell the model about it.
//
// The Claude-style hooks, the opencode plugin and the Pi extension all go
// through here, so a chat behaves the same in every agent. Agents come in two
// kinds, and use different calls:
//   - what we add stays in the chat (Claude Code, Codex, Grok): start, prompt
//   - the system prompt is rebuilt for every request (opencode, Pi): system
//
// State, inside the agent's config dir:
//   .tldr-sessions/<session id>  the level of one chat, "off" included
//   .tldr-active                 the last level used in any chat; missing means
//                                off. For agents that send no session id, and
//                                for status lines people pasted in long ago.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { clearFlag, getDefaultMode, parseModeChange, readFlag, safeWriteFlag } = require('./tldr-config');
const { OFF_NOTE, RULES_MARK, marker, reminder, render } = require('./tldr-ruleset');

const SESSIONS_DIR = '.tldr-sessions';
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

// The status line scripts look up ids of the first shape themselves; keep the
// pattern the same there. Any other id is hashed, so it can't name a path.
const sessionFile = (id) =>
  /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : crypto.createHash('sha256').update(id).digest('hex');

function createSession({ dir, parse = parseModeChange, now = Date.now }) {
  const flag = path.join(dir, '.tldr-active');
  const sessions = path.join(dir, SESSIONS_DIR);
  // Long-lived plugins keep their own answer, so a config dir that can't be
  // written still gives a working chat.
  const memory = new Map();

  const key = (id) => (id ? sessionFile(String(id)) : '');
  const recorded = (id) => memory.get(key(id)) || (id && readFlag(path.join(sessions, key(id)))) || null;

  function record(id, level) {
    memory.set(key(id), level);
    if (id) safeWriteFlag(path.join(sessions, key(id)), level);
  }

  function save(id, level) {
    record(id, level);
    if (level === 'off') clearFlag(flag);
    else safeWriteFlag(flag, level);
  }

  function forgetOld() {
    try {
      if (fs.lstatSync(sessions).isSymbolicLink()) return;
      for (const name of fs.readdirSync(sessions)) {
        const file = path.join(sessions, name);
        const st = fs.lstatSync(file);
        if (st.isFile() && now() - st.mtimeMs > KEEP_MS) fs.unlinkSync(file);
      }
    } catch (e) { /* nothing recorded yet, or not ours to clean */ }
  }

  const current = ({ sessionId } = {}) => recorded(sessionId) || readFlag(flag) || 'off';

  // A chat starts or comes back. `source` is Claude Code's word for which:
  // "startup" and "clear" take the user's default level, anything else keeps
  // the level the chat had, if it had one.
  function start({ sessionId, source } = {}) {
    const fresh = source === 'startup' || source === 'clear';
    const kept = fresh ? null : recorded(sessionId);
    const level = kept || getDefaultMode();
    forgetOld();
    save(sessionId, level);
    if (level !== 'off') return render({ form: 'rules', level });
    return kept ? OFF_NOTE : '';
  }

  // The user sent a message. A level change gets the full rules once; after
  // that a one-line reminder keeps them alive.
  function prompt({ sessionId, text } = {}) {
    const before = current({ sessionId });
    const change = parse(String(text || ''));
    if (!change) return before === 'off' ? '' : reminder(before);
    const level = change.action === 'clear' ? 'off' : change.mode;
    save(sessionId, level);
    if (level !== 'off') return render({ form: 'rules', level });
    return before === 'off' ? '' : OFF_NOTE;
  }

  // What to add to a system prompt that may already hold a rules file's copy.
  // When the same level's rules are already present (e.g. top of AGENTS.md),
  // append a short reminder at the end so the rules don't decay in long chats.
  function system({ sessionId, systemPrompt = '' } = {}) {
    const level = current({ sessionId });
    if (level === 'off') return systemPrompt.includes(RULES_MARK) ? OFF_NOTE : '';
    return systemPrompt.includes(marker(level)) ? reminder(level) : render({ form: 'rules', level });
  }

  // A chat started by another chat works at that one's level.
  function adopt({ sessionId, from }) {
    if (sessionId) record(sessionId, current({ sessionId: from }));
  }

  return { start, prompt, current, system, adopt };
}

module.exports = { createSession, SESSIONS_DIR };
