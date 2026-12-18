'use strict';

// The JSON payload an agent pipes into a hook.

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
    try { input = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch (e) { /* no payload */ }
    try { callback(input && typeof input === 'object' ? input : {}); } catch (e) { /* stay silent */ }
  };
  if (process.stdin.isTTY) { finish(); return; }
  timer = setTimeout(finish, WAIT_MS);
  process.stdin.setEncoding('utf8'); // keeps multibyte characters whole across chunks
  process.stdin.on('data', (chunk) => { if (raw.length < MAX_CHARS) raw += chunk; });
  process.stdin.on('error', finish);
  process.stdin.on('end', finish);
}

module.exports = { readInput, sessionIdOf };
