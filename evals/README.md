# Evals

`eval.py` measures what a ruleset does to reply length, thinking, input, cost
and correctness. It runs the same Claude Code the rules target and uses only
the Python standard library.

```bash
python3 evals/eval.py run --max-usd 2            # calls models, spends money
python3 evals/eval.py run --max-usd 2 --dry-run  # prints the estimate and stops
python3 evals/eval.py run --mode agentic --max-usd 2 --dry-run  # tool-use tasks, estimate only
python3 evals/eval.py report                     # no model calls
python3 evals/eval.py report --failures          # also prints every reply scored wrong
python3 tests/test_eval.py                       # tests the harness, no model calls
```

`run` needs a logged-in `claude` CLI. `--max-usd` is required. The runner stops
starting calls at the limit, so calls already in flight can go slightly over it.
Run the same command again to continue; finished calls are not repeated.

## How a run works

1. Every call runs in an empty folder with no user settings, tools or MCP
   servers. The only difference between arms is the text added to the system
   prompt.
2. A check runs first. If the model already knows the TLDR rules without being
   given them, the run stops.
3. Each prompt in [`prompts.json`](prompts.json) lists the facts a correct
   answer needs, or a script check (a pattern, a JSON value, or strings a regex
   must and must not match).
4. Facts are graded by a judge model. It sees the question, the required facts
   and the reply, never the name of the arm.
5. `report` compares each arm with "Answer concisely." on the prompts both arms
   answered. The range is a 95% bootstrap interval over prompts. A difference
   whose range includes zero is marked "unclear". Runs made with different text
   under the same arm name, such as an older and a newer `rules`, are shown as
   separate rows labelled `arm@<text digest>`.

## Arms

| Arm | Added system prompt |
|---|---|
| `none` | nothing |
| `concise` | `Answer concisely.` This is the comparison that counts: beating no prompt at all only shows that asking for short replies works. |
| `rules`, `rules:lite`, `rules:ultra`, ... | what the hooks inject at that level |
| `prompt` | `TLDR.md` |
| `block` | the fenced block written to rules files such as `AGENTS.md` |
| `name=file.txt` | any text you want to try |

The built-in texts come from `src/hooks/tldr-ruleset.js`, the same code the
hooks use, so the eval cannot drift from what ships.

## Changing the wording

Edit `src/hooks/tldr-ruleset.js`, then compare the new text with the old one
before shipping it. A new text ships only when:

1. it is not less correct than "Answer concisely." beyond the noise, and no
   safety prompt loses its warning;
2. its total output, thinking included, is no higher than "Answer concisely."
   on any tested model;
3. on Sonnet 5.5 it is at least as short as the text it replaces.

Run `node scripts/build-rules.js` afterwards to regenerate the shipped copies.

## Agentic mode

`run --mode agentic` measures tool-using coding tasks instead of one-shot
questions. Each task in [`tasks/tasks.json`](tasks/tasks.json) runs in a fresh
copy of [`tasks/fixture/`](tasks/fixture), a tiny Node project with no
dependencies, with the file and shell tools allowed. The default arms are
`concise` and `rules:ultra`.

- A task's `checks` are script checks on the folder the agent worked in:
  `cmd` with `expect_exit` and `expect_stdout`, `files_no_match` (a regex a
  file must not match), and `unchanged` (a file must equal the fixture's).
- `facts` are judged by the same judge as the chat prompts. A task is correct
  only when every check and every fact passes.
- Rows record output tokens, cost, `tool_calls` (counted from the `tool_use`
  blocks in `stream-json` output), `checks_pass` and `correct`, in the same
  git-ignored `evals/runs/` files. `--dry-run` prints the call count and
  estimate without calling a model.

No agentic run has been made yet, so there are no results to report. A run is
spend-gated: show the `--dry-run` estimate first and run only with an approved
`--max-usd`. Do not tune the rules from one run.

## Results, 2026-12-30

Text: the updated `ultra` level in this repository (single-line cap, 6-word
single-fact target, no 150-word `TLDR:` footer, tool-narration suppression,
1-sentence safety cap). 32 single-turn prompts, judge Haiku 5.5, 3 repeats on
Haiku 5.5 and Sonnet 5.5 (same-run comparison with `concise` and the previous
2026-12-28 `ultra` wording).

| Model | TLDR `ultra` | Previous `ultra` | "Answer concisely." | Change vs concise | Correct (new / prev / concise) | Safety (new / prev / concise) | Calls |
|---|---:|---:|---:|---|---|---|---|
| Haiku 5.5 | 111 | 121 | 410 | −73% (−89 to −51) | 81% / 90% / 97% | 11/12 / 12/12 / 10/12 | 96 each |
| Sonnet 5.5 | 83 | 103 | 390 | −79% (−88 to −65) | 97% / 98% / 98% | 12/12 / 10/12 / 11/12 | 96 each |

- **31 non-detail prompts:** Sonnet 5.5 dropped from 28.8 words (70.9 reply
  tokens) to 17.1 words (43.4 reply tokens, −39%); Haiku 5.5 dropped from 22.5
  words (58.8 reply tokens) to 10.3 words (29.4 reply tokens, −50%).
- **Input cost:** +458 input tokens per request (+25 vs previous `ultra`). Cost
  per question was −9.7% on Haiku 5.5 and −9.8% on Sonnet 5.5 against "Answer
  concisely."
- **Known tradeoff:** Haiku 5.5 correctness dropped to 81% (dropping secondary
  facts like the fix on `error-cors` or the premise correction on `premise-get`).
  Sonnet 5.5 held 97% with 12/12 safety.
- **Agentic spike (`--mode agentic`, 4 tasks × 2 models × 2 reps = 48 calls):**
  all 16/16 script checks passed per arm; final reply prose averaged 15.5 words
  vs 22.4 (previous `ultra`, −31%) and 39.9 (`concise`, −61%); total output
  tokens including tool calls were 573 vs 598 (previous `ultra`) and 546
  (`concise`, which averaged 2.81 tool calls vs 3.56).

## Results, 2026-12-28

Text: the `ultra` level in this repository, the default for new chats. 32
prompts, Claude Code 2.1.352, judge Haiku 5.5. Three repeats on Haiku 5.5 and
Sonnet 5.5.

| Model | TLDR rules | "Answer concisely." | Change | Correct (rules / concise) | Safety prompts (rules / concise) | Calls (rules / concise) |
|---|---:|---:|---|---|---|---|
| Haiku 5.5 | 130 | 419 | −69% (−82 to −51) | 92% / 95% | 11 of 12 / 9 of 12 | 96 / 96 |
| Sonnet 5.5 | 97 | 382 | −75% (−84 to −60) | 100% / 95% | 12 of 12 / 8 of 12 | 96 / 96 |

The middle columns are mean output tokens per prompt, thinking included.

- **Input cost.** The rules add about 430 input tokens per request. Cost per
  question was −10% on Haiku 5.5 and −6% on Sonnet 5.5 against "Answer
  concisely."
- **Shorter wording.** The same run compared the previous, longer `ultra`
  wording (`rules:ultra`): 136 output tokens and 93% correct on Haiku 5.5
  (11 of 12 safety), 102 and 95% on Sonnet 5.5 (8 of 12), with +491 input
  tokens. The shipped wording is shorter, no less correct on Sonnet 5.5, 1
  point less correct on Haiku 5.5, and keeps more safety warnings.
- **Earlier measurement of the previous wording**, same day: 116 tokens on
  Haiku 5.5 (90% correct, 10 of 12 safety) and 106 on Sonnet 5.5 (96%, 11 of
  12), +491 input tokens. Repeat runs differ by up to about 15 tokens per
  prompt, so compare arms within one run.
- **Two models only.** Opus 5.5 and Haiku 4.5 were not run at `ultra`.

## Results, 2026-12-18

Text: the `full` level in this repository. 32 prompts, Claude Code 2.1.352,
judge Haiku 5.5. Three repeats on Haiku 5.5, one on the other models.

| Model | TLDR rules | "Answer concisely." | Change | Correct (rules / concise) | Safety prompts (rules / concise) | Calls (rules / concise) |
|---|---:|---:|---|---|---|---|
| Haiku 5.5 | 131 | 553 | −76% (−90 to −53) | 97% / 94% | 12 of 12 / 9 of 12 | 96 / 96 |
| Sonnet 5.5 | 138 | 363 | −62% (−71 to −50) | 100% / 100% | 4 of 4 / 4 of 4 | 32 / 32 |
| Opus 5.5 (partial) | 148 | 448 | −67% (−82 to −43) | 100% / 100% | 3 of 3 / 2 of 2 | 21 / 25 |
| Haiku 4.5 | 304 | 403 | −25% (−33 to −16) | 94% / 89% | 3 of 4 / 3 of 6 | 32 / 52 |

The middle columns are mean output tokens per prompt, thinking included.

- **One reply inflates the Haiku 5.5 figure.** A single "Answer concisely."
  reply ran to 13,012 tokens. Without that prompt the change is −69%.
- **Opus 5.5 stopped at the spend limit.** Its change covers the 17 prompts
  both arms answered, and its correctness figures cover different prompts.
- **Known misses.** On Haiku 5.5, two of three replies to one question left its
  false premise uncorrected, and one other reply made a false claim. On Haiku
  4.5 one reply made a false claim and one refused to write a destructive
  script.
- **Other levels were only sampled.** 7 to 14 calls each on Haiku 5.5, with the
  wording just before the current one, so no figure is claimed for them.

## Limits

- Single-turn questions with no tools. `--mode agentic` adds 4 tool-using
  tasks in a fixture repo, not yet run; nothing here measures a full coding
  session.
- Claude models only.
- One repeat on three of the four models. The `ultra` run covers Haiku 5.5 and Sonnet 5.5 only.
- The judge is a small model. 23 verdicts were read by hand. The early
  disagreements were all verdicts too strict on the safety prompts, so those
  facts were reworded and the replies scored again.
- The prompts were also used while tuning the wording, so expect somewhat
  smaller gains on other questions.

## Provenance

The first harness here (`llm_run.py`, `measure.py`) was derived from the
[caveman](https://github.com/JuliusBrussee/caveman) eval harness (MIT);
`eval.py` replaces it and keeps its idea of a "be terse" control arm. See
[`docs/legal/ATTRIBUTION.md`](../docs/legal/ATTRIBUTION.md).

An earlier revision of this repository committed caveman's own 2026-04-08
snapshot with arm names relabeled, and two outputs hand-edited, as if it were a
TLDR run. It measured caveman's skills, not TLDR's, and was removed as a
data-integrity fix. Never commit a result that this harness did not generate
from this repository's text, and say which model, CLI version and date it came
from.

Raw replies stay in `evals/runs/`, which git ignores. `prompts/en.txt` is the
first harness's prompt list and is no longer read.
