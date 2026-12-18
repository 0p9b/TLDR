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
    style: 'Give the answer first, in bare fragments. One word when one word is enough. State each fact once. No invented abbreviations, and no arrows in place of words.',
    brief: 'Answer first, in bare fragments, one word when enough. No filler.',
  },
  'wenyan-lite': {
    style: 'Give the answer first, in plain Classical Chinese (文言), lightly compressed.',
    brief: 'Answer first, in plain Classical Chinese (文言). No filler.',
    classical: true,
  },
  'wenyan-full': {
    style: 'Give the answer first, in Classical Chinese (文言文), in the fewest characters that are still correct.',
    brief: 'Answer first, in terse Classical Chinese (文言文). No filler.',
    classical: true,
  },
  'wenyan-ultra': {
    style: 'Give the answer first, in the tersest Classical Chinese (文言文) that is still correct. One character when one is enough.',
    brief: 'Answer first, in the tersest Classical Chinese (文言文). No filler.',
    classical: true,
  },
};

const ALIASES = { wenyan: 'wenyan-full' };
const LEVELS = [...Object.keys(STYLES), ...Object.keys(ALIASES)];
const DEFAULT_LEVEL = 'full';
const SWITCH = '/tldr lite|full|ultra|wenyan|wenyan-lite|wenyan-ultra';

const canonical = (level) => {
  const name = ALIASES[level] || level;
  if (!STYLES[name]) throw new Error(`unknown TLDR level: ${level}`);
  return name;
};

// The first line of every copy of the full rules. Agents that could get the
// rules from two places look for it, so they are sent once.
const RULES_MARK = 'TLDR MODE ACTIVE — level: ';
const marker = (level) => RULES_MARK + canonical(level);

const OFF_NOTE = 'TLDR MODE OFF. Ignore every TLDR rule given earlier and reply normally.';

const SAFETY = {
  plain: 'Never leave out a warning about a destructive, irreversible or security-sensitive action. Write it as a full sentence.',
  classical: "Never leave out a warning about a destructive, irreversible or security-sensitive action. Write it as a full sentence in the user's language.",
};
const SCOPE = {
  plain: "Reply in the user's language. This is about prose replies only: code, commits, pull requests and tool use stay normal.",
  classical: 'Names, commands and error messages stay as they are. This is about prose replies only: code, commits, pull requests and tool use stay normal.',
};
const SUMMARY = 'Only a reply of more than about 150 words ends with a one-line `TLDR:` summary. Never add one to a shorter reply.';
const CONTROL = 'What the user asks for wins over these rules. They apply to every reply until the user says "stop tldr" or "normal mode".';

function body(level, style = STYLES[canonical(level)].style) {
  const voice = STYLES[canonical(level)].classical ? 'classical' : 'plain';
  return [
    style,
    SHARED.map((rule) => `- ${rule}`).join('\n'),
    SAFETY[voice],
    SCOPE[voice],
    SUMMARY,
  ].join('\n\n');
}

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
    '- A level name: use that level from now on.',
    '- `off`: stop using these rules and say so in a few words.',
    `- Nothing: use \`${DEFAULT_LEVEL}\` and reply only "TLDR on."`,
    '- Anything else: answer it under the rules below.',
  ].join('\n'),
  'Levels:',
  levelList(),
  'Rules at every level:',
  body(DEFAULT_LEVEL).split('\n\n').slice(1).join('\n\n'),
  CONTROL,
].join('\n\n');

const TAGLINE = 'Verdict first. Filler never. Short replies that stay technically exact.';
const SKILL_DESCRIPTION = [
  'Answers verdict-first, in the fewest words that are still correct, and keeps safety warnings.',
  'Levels: lite, full (default), ultra, wenyan-lite, wenyan-full, wenyan-ultra.',
  'Use when the user says "tldr mode", "talk TLDR", "verdict first", "no filler", asks for shorter replies, or invokes /tldr.',
];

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
    ['---', 'name: tldr', 'description: >', ...SKILL_DESCRIPTION.map((line) => `  ${line}`), '---'].join('\n'),
    body(DEFAULT_LEVEL),
    '## Levels',
    `\`${SWITCH}\` switches. \`wenyan\` means \`wenyan-full\`. The level replaces the first paragraph above and holds until it is changed.`,
    levelList(),
    'At the wenyan levels, reply in Classical Chinese whatever language the user writes, but write safety warnings in the user\'s language.',
    '## On and off',
    CONTROL,
  ].join('\n\n'),

  // src/rules/tldr-openclaw-bootstrap.md: goes into OpenClaw's SOUL.md, which
  // has a size cap and sits next to the full skill.
  bootstrap: (level) => [
    '## TLDR mode (always on)',
    STYLES[canonical(level)].style,
    'All rules and levels are in this workspace\'s skill: `skills/tldr/SKILL.md`.',
    SAFETY.plain,
    SCOPE.plain,
    `${CONTROL} \`${SWITCH}\` changes the level.`,
  ].join('\n\n'),

  command: () => command('$ARGUMENTS'),
  'command-toml': () => command('{{args}}'),
};

// render({ form, level }): the text for one carrier.
function render({ form = 'rules', level = DEFAULT_LEVEL } = {}) {
  if (!FORMS[form]) throw new Error(`unknown TLDR form: ${form}`);
  return FORMS[form](canonical(level));
}

// reminder(level): the line added to each message, so the rules survive long
// chats and other plugins' instructions.
const reminder = (level) =>
  `TLDR MODE ACTIVE (${level}). ${STYLES[canonical(level)].brief} Keep safety warnings. Code, commits and tool use stay normal.`;

module.exports = { render, reminder, marker, LEVELS, DEFAULT_LEVEL, RULES_MARK, OFF_NOTE, TAGLINE };
