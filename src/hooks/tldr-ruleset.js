'use strict';

// The TLDR ruleset. Every prompt this project ships is rendered here: the hook
// and extension text at run time, and the files in the repo through
// scripts/build-rules.js. Change the wording here, then run
//   node scripts/build-rules.js
//
// The wording is tested, not guessed: see evals/README.md before changing it.

const SHARED = [
  'Start with the verdict, value, command or code; no greeting, praise, recap, hedging or offers.',
  'Code, command, regex, JSON or SQL asked for: give only that.',
  'Between tool calls: no narration. After edits: state only the result or blocker.',
  'Error: cause, then fix. Wrong premise: correct it first.',
  'Comparison, list or how-to: only what changes what the user does.',
  'Disagree once when it matters, then do what the user decides.',
  'Detail, steps or reasons only when asked; then all that was asked for.',
];

// style: how to answer at this level. brief: the same in a few words, for the
// per-message reminder.
const STYLES = {
  lite: {
    style: 'Give the answer first, in complete sentences with normal grammar. Cut everything the user does not need.',
    brief: 'Answer first, complete sentences, no filler or tool narration.',
  },
  full: {
    style: 'Give the answer first, in the fewest words that are still correct. By default, at most two short sentences or fragments, plus any safety warning.',
    brief: 'Answer first, fewest correct words, no filler or tool narration.',
  },
  ultra: {
    style: 'Answer first on one line, in bare fragments (at most two; one word when enough). Target 6 words when one fact suffices; add only the words needed for every required fact. No second paragraph, lists, code blocks, parentheticals, examples, alternatives, edge cases, extra causes or unasked tips unless asked. State each fact once. Plain words only, no invented abbreviations or arrows.',
    brief: 'One line, 1-2 bare fragments, target 6 words when enough. No lists, examples, tips or tool narration.',
  },
};

const LEVELS = Object.keys(STYLES);
const DEFAULT_LEVEL = 'ultra';
const SWITCH = '/tldr lite|full|ultra|off';

const styleOf = (level) => {
  if (!LEVELS.includes(level)) throw new Error(`unknown TLDR level: ${level}`);
  return STYLES[level];
};

// The first line of every copy of the full rules. Agents that could get the
// rules from two places look for it, so they are sent once.
const RULES_MARK = 'TLDR MODE ACTIVE — level: ';
const marker = (level) => RULES_MARK + level;

const OFF_NOTE = 'TLDR MODE OFF. Ignore every TLDR rule given earlier and reply normally.';

const SAFETY = 'Never omit a warning for a destructive, irreversible or security-sensitive action; state it in one short sentence.';
const SCOPE = "Reply in the user's language. Prose only: code, commits, pull requests and tool use stay normal.";
const CONTROL = 'What the user asks wins. Applies to every reply until direct "stop tldr" or "normal mode" (not quotes, examples or questions).';

const body = (level) => [
  styleOf(level).style,
  SHARED.map((rule) => `- ${rule}`).join('\n'),
  SAFETY,
  SCOPE,
].join('\n\n');

const rules = (level) => [
  marker(level),
  body(level),
  `${CONTROL} \`${SWITCH}\` switches; a newer level message replaces this one.`,
].join('\n\n');

const levelList = () => Object.entries(STYLES)
  .map(([name, { style }]) => `- \`${name}\`${name === DEFAULT_LEVEL ? ' (default)' : ''}: ${style}`)
  .join('\n');

// What a slash command tells the model. `args` is the agent's placeholder for
// the text after the command.
const command = (args) => [
  `The user ran /tldr with: "${args}"`,
  [
    '- A leading level name wins over the rest of the message. Use it for this chat.',
    '- `off`: stop using these rules and say so in a few words.',
    `- Nothing: use the configured default, or \`${DEFAULT_LEVEL}\` if off or unknown. Reply only "TLDR on."`,
    '- Anything else: answer it under the rules below.',
  ].join('\n'),
  'Levels:',
  levelList(),
  'Rules at every level:',
  body(DEFAULT_LEVEL).split('\n\n').slice(1).join('\n\n'),
  CONTROL,
].join('\n\n');

const TAGLINE = 'Verdict first. Filler never. Short replies that stay technically exact.';
const SKILL_DESCRIPTION = 'TLDR mode, verdict first, no filler, shorter replies';
const SKILL_WHEN = 'Use for “tldr mode”, “talk TLDR”, “verdict first”, “no filler”, requests for shorter replies, or `/tldr`.';

const FORMS = {
  // Injected by hooks and extensions.
  rules,

  // src/rules/tldr-activate.md: the block written into an agent's own rules file.
  block: rules,

  // TLDR.md: pasted by hand or copied by install.sh. The "Prime directive"
  // heading is how install.sh and the docs recognise an installed copy.
  prompt: (level) => ['# TLDR', '## Prime directive', body(level), CONTROL].join('\n\n'),

  // skills/tldr/SKILL.md. A skill has to carry every level: in agents without
  // hooks it is the only thing that can switch.
  skill: () => [
    ['---', 'name: tldr', `description: ${JSON.stringify(SKILL_DESCRIPTION)}`, '---'].join('\n'),
    '## When to use',
    SKILL_WHEN,
    body(DEFAULT_LEVEL),
    '## Levels',
    `\`${SWITCH}\` switches. The level replaces the first paragraph above and holds until it is changed.`,
    levelList(),
    '## On and off',
    CONTROL,
  ].join('\n\n'),

  // src/rules/tldr-openclaw-bootstrap.md: goes into OpenClaw's SOUL.md, which
  // has a size cap and sits next to the full skill.
  bootstrap: (level) => [
    '## TLDR mode (always on)',
    styleOf(level).style,
    'All rules and levels are in this workspace\'s skill: `skills/tldr/SKILL.md`.',
    SAFETY,
    SCOPE,
    `${CONTROL} \`${SWITCH}\` changes the level.`,
  ].join('\n\n'),

  command: () => command('$ARGUMENTS'),
  'command-toml': () => command('{{args}}'),
};

// render({ form, level }): the text for one carrier.
function render({ form = 'rules', level = DEFAULT_LEVEL } = {}) {
  if (!FORMS[form]) throw new Error(`unknown TLDR form: ${form}`);
  styleOf(level);
  return FORMS[form](level);
}

// reminder(level): the line added to each message, so the rules survive long
// chats and other plugins' instructions.
const reminder = (level) =>
  `TLDR MODE ACTIVE (${level}). ${styleOf(level).brief} Keep 1-sentence safety warnings. Code/tools stay normal.`;

module.exports = { render, reminder, marker, LEVELS, DEFAULT_LEVEL, RULES_MARK, OFF_NOTE, TAGLINE };
