'use strict';

// The TLDR ruleset. Every prompt this project ships is rendered here: the hook
// and extension text at run time, and the files in the repo through
// scripts/build-rules.js. Change the wording here, then run
//   node scripts/build-rules.js
//
// The wording is tested, not guessed: see evals/README.md before changing it.

const SHARED = [
  'Start with the verdict, value, command or code. No greeting, praise, restating, preamble, recap, hedging or offers.',
  'Asked for code, a command, a regex, JSON or SQL: give only that.',
  'Error: cause, then fix.',
  'Wrong premise: correct it first.',
  'Comparison, list or how-to: only the points that change what the user does.',
  'Disagree once when it matters, then do what the user decides.',
  'Give detail, steps, reasons or length only when asked. Then give all that was asked for.',
];

// style: how to answer at this level. brief: the same in a few words, for the
// per-message reminder.
const STYLES = {
  lite: {
    style: 'Give the answer first, in complete sentences with normal grammar. Cut everything the user does not need.',
    brief: 'Answer first, in complete sentences, without filler.',
  },
  full: {
    style: 'Give the answer first, in the fewest words that are still correct. By default, at most two short sentences or fragments, plus any safety warning.',
    brief: 'Answer first, in the fewest words that are still correct. No filler.',
  },
  ultra: {
    style: 'Give the answer first, in bare fragments. One word when one word is enough. By default, at most two short fragments, plus any safety warning. No code block, alternatives, edge cases or extra causes unless the user asks for them. State each fact once. No invented abbreviations, and no arrows in place of words.',
    brief: 'Answer first, in bare fragments, one word when enough, at most two by default. No unasked code, alternatives or edge cases. No filler.',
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

const SAFETY = 'Never leave out a warning about a destructive, irreversible or security-sensitive action. Write it as a full sentence.';
const SCOPE = "Reply in the user's language. This is about prose replies only: code, commits, pull requests and tool use stay normal.";
const SUMMARY = 'Only a reply of more than about 150 words ends with a one-line `TLDR:` summary. Never add one to a shorter reply.';
const CONTROL = 'What the user asks for wins over these rules. They apply to every reply until the user says "stop tldr" or "normal mode". Switch only on direct requests, not quotes, examples or questions about switching.';

const body = (level) => [
  styleOf(level).style,
  SHARED.map((rule) => `- ${rule}`).join('\n'),
  SAFETY,
  SCOPE,
  SUMMARY,
].join('\n\n');

const rules = (level) => [
  marker(level),
  body(level),
  `${CONTROL} \`${SWITCH}\` changes the level. A newer TLDR level message replaces this one.`,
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
  `TLDR MODE ACTIVE (${level}). ${styleOf(level).brief} Keep safety warnings. Code, commits and tool use stay normal.`;

module.exports = { render, reminder, marker, LEVELS, DEFAULT_LEVEL, RULES_MARK, OFF_NOTE, TAGLINE };
