#!/usr/bin/env node
// TLDR — session start hook (Claude Code, Codex, Grok, Cursor, Antigravity, ZCode)
//
// Prints the rules for the chat's level, in the envelope the agent expects.
// run({argv, env, input}) is the testable interface: it returns the exact
// string the hook prints. The stdin wiring at the bottom is the only
// process-level code.

const { resolveFlagDir } = require('./tldr-config');
const { createSession } = require('./tldr-session');
const { readInput, sessionIdOf } = require('./tldr-hook-input');

// Each agent wants session-start context in a different envelope.
const ENVELOPES = {
  // Claude / Codex / Grok: raw stdout becomes added context
  text: (text) => text || 'OK',
  // Cursor / ZCode sessionStart
  cursor: (text) => JSON.stringify({ additional_context: text }),
  // Antigravity PreInvocation
  antigravity: (text) => JSON.stringify({ injectSteps: [{ ephemeralMessage: text }] }),
};

function run({ argv = process.argv, env = process.env, input = {} } = {}) {
  const named = argv.find(a => a.startsWith('--format='));
  const format = (named && named.slice('--format='.length)) || env.TLDR_HOOK_FORMAT;
  const session = createSession({ dir: resolveFlagDir({ argv, env }) });
  const text = session.start({ sessionId: sessionIdOf(input), source: input.source });
  return (ENVELOPES[format] || ENVELOPES.text)(text);
}

module.exports = { run };

if (require.main === module) {
  readInput((input) => process.stdout.write(run({ input })));
}
