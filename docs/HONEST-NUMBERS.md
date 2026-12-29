# Honest Numbers

TLDR makes replies much shorter. Whether that saves money depends on your
workload. This page has the measured figures, the weak spots and the cases
where you should turn it off (`stop tldr`).

## What TLDR does

It adds a short instruction that makes the model **write shorter replies**. It
does not compress your input, your context, your files or tool results.

## Measured on 2026-12-28: `ultra`, the default level

Compared with a plain "Answer concisely.", not with no prompt at all. 32
single-turn questions, no tools, at the `ultra` level, which new chats use by
default.

| Model | Output tokens per reply | Change | Correct answers |
|---|---|---|---|
| Haiku 5.5 | 116, was 411 | −72% (−86 to −53) | 90%, was 95% |
| Sonnet 5.5 | 106, was 390 | −73% (−85 to −55) | 96%, was 95% |

The range in brackets is a 95% interval. Safety prompts: 10 of 12 against 11 of
12 on Haiku 5.5, and 11 of 12 against 8 of 12 on Sonnet 5.5. Method, call
counts, known misses and limits: [`evals/README.md`](../evals/README.md).

| Also measured (`ultra`) | Result |
|---|---|
| Input the rules add | about 490 tokens on the Claude 5.5 models, sent with every request |
| Time per reply, against "Answer concisely." | 1.3 s against 2.6 s on Haiku 5.5, 1.8 s against 3.8 s on Sonnet 5.5 |
| Cost of a single question, against "Answer concisely." | −11% on Haiku 5.5, −5% on Sonnet 5.5 |

## Measured on 2026-12-18: the `full` level

Compared with a plain "Answer concisely.", not with no prompt at all. 32
single-turn questions, no tools, at the `full` level.

| Model | Output tokens per reply | Change | Correct answers |
|---|---|---|---|
| Haiku 5.5 | 131, was 553 | −76% (−90 to −53) | 97%, was 94% |
| Sonnet 5.5 | 138, was 363 | −62% (−71 to −50) | 100%, was 100% |
| Opus 5.5 (partial run) | 148, was 448 | −67% (−82 to −43) | 100%, was 100% |
| Haiku 4.5 | 304, was 403 | −25% (−33 to −16) | 94%, was 89% |

The range in brackets is a 95% interval. One runaway control reply inflates the
Haiku 5.5 figure; without that prompt it is −69%. Method, call counts, known
misses and limits: [`evals/README.md`](../evals/README.md).

| Also measured | Result |
|---|---|
| Input the rules add | about 435 to 450 tokens on the Claude 5.5 models, sent with every request |
| Time per reply, against "Answer concisely." | 1.4 s against 3.3 s on Haiku 5.5, 2.3 s against 3.8 s on Sonnet 5.5 |
| Cost of a single question, against "Answer concisely." | −13% on Haiku 5.5, −4% on Sonnet 5.5, +1% on Haiku 4.5 |

The cost change is far smaller than the token change, because most of the bill
for a short question is Claude Code's own input.

**Not measured:** a full coding session, agents other than Claude Code, and
non-Claude models. The levels other than `full` and `ultra` were only sampled.

## When TLDR wins

- **Explanations, comparisons, error help and yes/no questions.** These shrink
  the most, because the model would otherwise write several paragraphs.
- **Reading time.** Shorter replies finish sooner and read faster, whatever you
  pay for.

## When TLDR loses

- **Agent work that is mostly tool calls.** The rules are sent with every
  request, and a request that only calls a tool has no prose to shorten.
- **Replies that are already short.** If there is little to cut, you pay for
  the rules and get nothing back.
- **Requests for detail.** When you ask for a full explanation you get one. On
  that prompt, replies were as long as without TLDR or longer.
- **Billing per request or per credit.** A shorter answer is the same request.
- **Older small models.** Haiku 4.5 saves only a quarter, because most of its
  output is thinking, which the rules do not reduce.

Input tokens dominate a session's bill, so do not expect the percentage above
on your invoice.

## Measure it yourself

1. **An A/B on your own work outranks this page.** Run the same task with and
   without TLDR and compare your provider's usage page. If TLDR costs more,
   turn it off.
2. **Repeat our measurement** with
   `python3 evals/eval.py run --max-usd 2`. See
   [`evals/README.md`](../evals/README.md).

## Older figures

The "60–75%" and "−82.1%" figures in [`data/benchmarks.md`](../data/benchmarks.md)
come from the v0.13 to v0.18 prompts. They counted prose only, were compared
with no prompt, and did not check correctness. They do not describe the current
text.

Found a workload where these numbers are wrong?
[Open an issue](https://github.com/0p9b/TLDR/issues) with your A/B and it goes
on this page.

---

*Page format adapted from the upstream caveman project's honest-numbers doc;
see [`legal/ATTRIBUTION.md`](legal/ATTRIBUTION.md).*
