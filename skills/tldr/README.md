# TLDR

Verdict first. Filler never.

## What it does

Makes replies short: the answer comes first, and only what you need follows. It changes prose only. Code, commands, error text, tool use and safety warnings stay as they are. Ask for detail and you get it in full. The level holds for the whole chat until you change it.

## Levels

| Level | Replies |
|-------|---------|
| `lite` | Complete sentences, without anything you don't need. |
| `full` | Default. At most two short sentences or fragments. |
| `ultra` | Bare fragments. One word when one is enough. |
| `wenyan-lite` | Plain Classical Chinese, lightly compressed. |
| `wenyan-full` / `wenyan` | Classical Chinese in the fewest characters that are still correct. |
| `wenyan-ultra` | The tersest Classical Chinese that is still correct. |

A warning about a destructive, irreversible or security-sensitive action is never left out, at any level.

## How to invoke

```
/tldr              # full (default)
/tldr lite
/tldr ultra
/tldr wenyan       # Classical Chinese
stop tldr          # back to normal prose
```

## Example output

Question: "Why does my React component re-render?"

Normal prose:
> Your component re-renders because you create a new object reference each render. Wrapping it in `useMemo` will fix the issue.

`full`:
> It gets a new object on every render, which counts as a changed prop. Wrap the object in `useMemo`.

`ultra`:
> New object each render. `useMemo`.

## See also

- [`SKILL.md`](./SKILL.md) — the instructions the model reads
- [TLDR README](https://github.com/0p9b/TLDR#readme) — repo overview and install
