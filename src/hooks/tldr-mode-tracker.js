#!/usr/bin/env node
// TLDR — UserPromptSubmit hook (Claude Code, Codex, Grok)
//
// Watches for "/tldr <level>" ("$tldr <level>" in Codex) and "stop tldr", and
// adds the rules or the one-line reminder to the message.
// run(input, opts) is the testable interface: hook payload in, hook JSON out,
// or null for "print nothing".

const { resolveFlagDir } = require('./tldr-config');
const { createSession } = require('./tldr-session');
const { readInput, sessionIdOf } = require('./tldr-hook-input');

function run(input, { dir = resolveFlagDir() } = {}) {
  const text = createSession({ dir }).prompt({ sessionId: sessionIdOf(input), text: input.prompt });
  return text && {
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text },
  } || null;
}

module.exports = { run };

if (require.main === module) {
  readInput((input) => {
    const out = run(input);
    if (out) process.stdout.write(JSON.stringify(out));
  });
}
