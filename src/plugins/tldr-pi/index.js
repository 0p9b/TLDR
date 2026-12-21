// TLDR — Pi Coding Agent extension.
//
// Pi has no JSON hook config; extensions are JS modules declared by a package's
// `pi.extensions` manifest entry. The injection point is `before_agent_start`,
// where the ruleset is added to the system prompt on every turn
// (Pi has no per-session system-prompt slot).
//
// The level of each chat and the text for it come from tldr-session.js, shared
// with the other agents; this file only maps Pi's events onto it.

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));

// Installed layout: <dir>/extensions/tldr/{index.js,lib/}. Pi treats a global
// `hooks/` dir as a legacy extensions dir and warns on every start, so the
// shared modules ship inside the extension instead.
// Repo layout: src/plugins/tldr-pi/index.js alongside src/hooks/.
function loadShared(name) {
  for (const rel of [join('lib', name), join('..', '..', 'hooks', name)]) {
    try { return require(join(here, rel)); } catch (e) { /* try next */ }
  }
  // A missing shared module means a broken install: fail loudly at load time
  // instead of running with silently different behavior.
  throw new Error(`TLDR Pi extension: shared module ${name} not found next to ${here}`);
}

const { parseModeChange } = loadShared('tldr-config.js');
const { createSession } = loadShared('tldr-session.js');

export default function tldrExtension(pi) {
  // Pi's own agent dir is the fallback; TLDR_CONFIG_DIR still wins.
  const session = createSession({ dir: process.env.TLDR_CONFIG_DIR || join(here, '..', '..') });

  // Pi keeps one process per chat, so without an id the process is the chat.
  const idOf = (ctx) => {
    try { return ctx?.sessionManager?.getSessionId?.() || ''; } catch (e) { return ''; }
  };
  const say = (ctx, level) => ctx?.ui?.notify?.(level === 'off' ? 'TLDR off' : `TLDR: ${level}`, 'info');

  session.start();

  pi.registerCommand('tldr', {
    description: 'Set TLDR mode: lite|full|ultra|off (no arg = default)',
    handler: async (args, ctx) => {
      const arg = String(args || '').trim().toLowerCase();
      const sessionId = idOf(ctx);
      if (arg !== 'status') {
        if (!parseModeChange(`/tldr ${arg}`)) {
          ctx?.ui?.notify?.(`TLDR: unknown mode "${arg}"`, 'error');
          return;
        }
        session.prompt({ sessionId, text: `/tldr ${arg}` });
      }
      say(ctx, session.current({ sessionId }));
    },
  });

  // "stop tldr", "activate tldr": the same parser as the other agents.
  pi.on('input', async (event, ctx) => {
    if (event?.source === 'extension') return;
    session.prompt({ sessionId: idOf(ctx), text: event?.text });
  });

  pi.on('session_start', async (event, ctx) => {
    const sessionId = idOf(ctx);
    // Pi reports a continued chat as "startup" too. A new chat has a new id, so
    // keeping a recorded level is right for both.
    session.start({ sessionId, source: sessionId && event?.reason !== 'new' ? 'resume' : 'startup' });
    const level = session.current({ sessionId });
    if (level !== 'off') ctx?.ui?.notify?.(`TLDR loaded: ${level}`, 'info');
  });

  // Pi builds its prompt from systemPromptOptions. A returned systemPrompt
  // replaces that whole prompt for the run, which also discards what other
  // extensions put in `sections`. So the rules go in as a section when Pi
  // offers one, and are appended to the prompt on a Pi that does not.
  pi.on('before_agent_start', async (event, ctx) => {
    const before = event?.systemPrompt || '';
    const options = event?.systemPromptOptions;
    const mine = options?.sections?.tldr;
    // Our own section is not a rules file's copy of the rules.
    const text = session.system({ sessionId: idOf(ctx), systemPrompt: mine ? before.replace(mine, '') : before });
    if (options) {
      const sections = { ...(options.sections || {}) };
      if (text) sections.tldr = text; else delete sections.tldr;
      options.sections = sections;
      return;
    }
    if (text) return { systemPrompt: before ? `${before}\n\n${text}` : text };
  });
}
