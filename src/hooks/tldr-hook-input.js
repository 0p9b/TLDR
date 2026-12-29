'use strict';

// The JSON payload an agent pipes into a hook.

const fs = require('fs');

const WAIT_MS = 1000;
const MAX_CHARS = 4 * 1024 * 1024;

const sessionIdOf = (input) =>
  [input.session_id, input.sessionId, input.conversation_id, input.conversationId]
    .find(id => typeof id === 'string' && id) || '';

// Calls back once with the payload, or with {} when there is none. Some agents
// send nothing and leave the pipe open, so it stops waiting after a second.
// A hook must never break the user's agent: errors end in a silent exit 0.
function readInput(callback) {
  let raw = '';
  let timer;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    process.stdin.destroy();
    let input = {};
    let parsed = false;
    try {
      const j = JSON.parse(raw.replace(/^\uFEFF/, ''));
      if (j && typeof j === 'object') { input = j; parsed = true; }
    } catch (e) { /* no payload */ }
    // TLDR_DEBUG=1 prints key names only, never values, so a payload can be
    // checked for a session id without logging anything private. Some agents
    // swallow hook stderr; TLDR_DEBUG_FILE appends the same line to a file.
    if (parsed && (process.env.TLDR_DEBUG === '1' || process.env.TLDR_DEBUG_FILE)) {
      const line = `[tldr] hook input keys: ${Object.keys(input).join(', ') || '(none)'}\n`;
      try { if (process.env.TLDR_DEBUG === '1') process.stderr.write(line); } catch (e) { /* stay silent */ }
      try { if (process.env.TLDR_DEBUG_FILE) fs.appendFileSync(process.env.TLDR_DEBUG_FILE, line); } catch (e) { /* stay silent */ }
    }
    try { callback(input); } catch (e) { /* stay silent */ }
  };
  if (process.stdin.isTTY) { finish(); return; }
  timer = setTimeout(finish, WAIT_MS);
  process.stdin.setEncoding('utf8'); // keeps multibyte characters whole across chunks
  process.stdin.on('data', (chunk) => { if (raw.length < MAX_CHARS) raw += chunk; });
  process.stdin.on('error', finish);
  process.stdin.on('end', finish);
}

module.exports = { readInput, sessionIdOf };
