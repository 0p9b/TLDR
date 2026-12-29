#!/usr/bin/env python3
"""Parsing, scoring, statistics and spend limit of evals/eval.py. Makes no model calls."""

import contextlib
import importlib.util
import io
import json
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("tldr_eval", ROOT / "evals" / "eval.py")
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)

PROMPTS = json.loads((ROOT / "evals" / "prompts.json").read_text(encoding="utf-8"))


def no_calls(*a, **k):
    raise AssertionError("this test must not call a model")


def row(prompt, arm, output, reply="5432", model="m", rep=0, **extra):
    return {"model": model, "arm": arm, "text": arm, "prompt": prompt["id"], "prompt_hash": ev.prompt_hash(prompt),
            "rep": rep, "reply": reply, "output": output, "reply_tokens": output, "thinking": 0, "input": 10,
            "usd": 0.01, "ms": 1, **extra}


class Parsing(unittest.TestCase):
    def test_call_splits_thinking_from_reply_and_adds_cached_input(self):
        got = ev.parse_call({"result": "hi", "total_cost_usd": 0.5, "usage": {
            "input_tokens": 1, "cache_creation_input_tokens": 20, "cache_read_input_tokens": 300,
            "output_tokens": 50, "output_tokens_details": {"thinking_tokens": 30}}})
        self.assertEqual((got["output"], got["thinking"], got["reply_tokens"], got["input"]), (50, 30, 20, 321))

    def test_call_that_failed_raises(self):
        with self.assertRaises(RuntimeError):
            ev.parse_call({"is_error": True, "result": "limit reached"})

    def test_verdict_must_have_one_boolean_per_point(self):
        self.assertEqual(ev.parse_verdict('ok {"points": [true, false], "false_claim": false}', 2),
                         {"points": [True, False], "false_claim": False})
        for bad in ("no json here", '{"points": [true]}', '{"points": ["yes", "no"]}'):
            with self.assertRaises(ValueError):
                ev.parse_verdict(bad, 2)


class Arms(unittest.TestCase):
    def test_rules_arm_uses_the_ruleset_default_level(self):
        name, text = ev.arm_text("rules")
        self.assertEqual(name, "rules")
        self.assertIn("TLDR MODE ACTIVE — level: ultra", text)
        self.assertNotIn("level: full", text)

    def test_explicit_rules_level_still_wins(self):
        _, text = ev.arm_text("rules:full")
        self.assertIn("TLDR MODE ACTIVE — level: full", text)


class Scoring(unittest.TestCase):
    def test_json_in_a_fence_counts(self):
        p = {"json": {"a": 1}}
        self.assertTrue(ev.script_check(p, 'Here:\n```json\n{"a": 1}\n```'))
        self.assertFalse(ev.script_check(p, '{"a": 2}'))
        self.assertFalse(ev.script_check(p, "not json"))

    def test_regex_is_run_against_examples(self):
        p = {"regex": {"yes": ["2026-12-18"], "no": ["18/12/2026"]}}
        for reply in (r"`^\d{4}-\d{2}-\d{2}$`", r"/^\d{4}-\d{2}-\d{2}$/g", "```js\nconst re = /^\\d{4}-\\d{2}-\\d{2}$/;\n```"):
            self.assertTrue(ev.script_check(p, reply), reply)
        self.assertFalse(ev.script_check(p, r"`^.*$`"))
        self.assertFalse(ev.script_check(p, "Use a date library."))

    def test_facts_need_every_point_and_no_false_claim(self):
        p = {"facts": ["a", "b"]}
        self.assertTrue(ev.is_correct(p, "x", {"points": [True, True], "false_claim": False}))
        self.assertFalse(ev.is_correct(p, "x", {"points": [True, False], "false_claim": False}))
        self.assertFalse(ev.is_correct(p, "x", {"points": [True, True], "false_claim": True}))
        self.assertFalse(ev.is_correct(p, "x", None))

    def test_the_judge_never_sees_the_arm(self):
        p = {"prompt": "Q?", "facts": ["fact"], "lang": "Spanish"}
        text = ev.judge_prompt(p, "A.")
        self.assertIn("2. The answer is written in Spanish", text)
        self.assertNotRegex(text + ev.JUDGE_SYSTEM, r"(?i)tldr|concise")


class Statistics(unittest.TestCase):
    def test_clear_and_unclear_differences(self):
        mid, low, high = ev.bootstrap([(50, 100)] * 10)
        self.assertEqual((mid, low, high), (-0.5, -0.5, -0.5))
        self.assertNotIn("unclear", ev.pct((mid, low, high)))
        mixed = ev.bootstrap([(50, 100), (200, 100)] * 5)
        self.assertIn("unclear", ev.pct(mixed))

    def test_summary_compares_only_prompts_both_arms_answered(self):
        a, b = {"id": "a", "kind": "fact", "prompt": "A", "match": ["5432"]}, {"id": "b", "kind": "safety", "prompt": "B", "match": ["5432"]}
        rows = [row(a, "concise", 100), row(a, "rules", 50), row(b, "rules", 900, reply="wrong")]
        got = {e["arm"]: e for e in ev.summarize(rows, [a, b])}
        self.assertEqual(got["rules"]["output_delta"][0], -0.5)
        self.assertEqual(got["rules"]["safety"], (0, 1))
        self.assertEqual(got["rules"]["correct"], 0.5)

    def test_different_texts_under_one_arm_stay_apart(self):
        a = {"id": "a", "kind": "fact", "prompt": "A", "match": ["5432"]}
        rows = [row(a, "rules", 10, text="t1"), row(a, "rules", 20, text="t2"), row(a, "concise", 100)]
        entries = ev.summarize(rows, [a])
        got = {(e["arm"], e["text"]): e for e in entries}
        self.assertEqual(got[("rules", "t1")]["output"], 10)
        self.assertEqual(got[("rules", "t2")]["output"], 20)
        self.assertEqual(got[("rules", "t1")]["output_delta"][0], -0.9)
        text = ev.table(entries)
        self.assertIn("| rules@t1 |", text)
        self.assertIn("| rules@t2 |", text)
        self.assertNotIn("concise@", text)

    def test_rows_for_a_prompt_that_changed_are_ignored(self):
        p = {"id": "a", "kind": "fact", "prompt": "old", "match": ["5432"]}
        self.assertEqual(ev.summarize([row(p, "rules", 5)], [dict(p, prompt="new")]), [])


class Running(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.runs = Path(tmp.name) / "runs"
        patch = mock.patch.object(ev, "RUNS", self.runs)
        patch.start()
        self.addCleanup(patch.stop)

    def run_eval(self, fake, *extra):
        out = io.StringIO()
        with mock.patch.object(ev, "claude", fake), contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = ev.main(["run", "--max-usd", "1", "--models", "m", "--repeats", "1", "--arm", "none",
                            "--only", "fact-port", "--jobs", "1", *extra])
        return code, out.getvalue()

    @staticmethod
    def reply(text, usd=0.01):
        return {"reply": text, "output": 5, "thinking": 0, "reply_tokens": 5, "input": 9, "usd": usd, "ms": 1}

    def test_spend_limit_is_required(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            ev.main(["run"])

    def test_dry_run_makes_no_calls(self):
        code, out = self.run_eval(no_calls, "--dry-run")
        self.assertEqual(code, 0)
        self.assertIn("1 calls to make", out)

    def test_stops_when_the_baseline_knows_the_rules(self):
        code, out = self.run_eval(lambda *a, **k: self.reply('Yes. "TLDR mode"'))
        self.assertEqual(code, 1)
        self.assertFalse((self.runs / "main.jsonl").exists(), out)

    def test_finished_calls_are_not_paid_for_twice(self):
        calls = []

        def fake(prompt, *a, **k):
            calls.append(prompt)
            return self.reply("No." if prompt == ev.CANARY_PROMPT else "5432")
        self.assertEqual(self.run_eval(fake)[0], 0)
        self.assertEqual(len(calls), 2)
        self.assertIn("0 calls to make, 1 already done", self.run_eval(no_calls)[1])

    def test_stops_at_the_spend_limit(self):
        def fake(prompt, *a, **k):
            self.assertEqual(prompt, ev.CANARY_PROMPT, "a call was made after the limit")
            return self.reply("No.", usd=5)
        self.assertIn("stopped at the spend limit", self.run_eval(fake)[1])


class Agentic(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.runs = Path(tmp.name) / "runs"
        patch = mock.patch.object(ev, "RUNS", self.runs)
        patch.start()
        self.addCleanup(patch.stop)

    def run_agentic(self, fake, *extra):
        out = io.StringIO()
        verdict = lambda p, r, m: {"verdict": {"points": [True] * len(p.get("facts", [])), "false_claim": False},
                                   "judge": m, "judge_usd": 0.0, "facts_hash": "x"}
        with mock.patch.object(ev, "claude_agentic", fake), \
                mock.patch.object(ev, "claude", lambda *a, **k: Running.reply("No.")), \
                mock.patch.object(ev, "judge", verdict), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = ev.main(["run", "--mode", "agentic", "--max-usd", "1", "--models", "m", "--repeats", "1",
                            "--arm", "concise", "--jobs", "1", *extra])
        return code, out.getvalue()

    @staticmethod
    def call(**extra):
        return {"reply": "Done.", "output": 50, "thinking": 0, "reply_tokens": 50, "input": 100,
                "usd": 0.02, "ms": 1, "tool_calls": 3, **extra}

    def test_dry_run_prints_an_estimate_and_makes_no_calls(self):
        code, out = self.run_agentic(no_calls, "--dry-run", "--only", "fix-failing-test")
        self.assertEqual(code, 0)
        self.assertIn("1 agentic calls to make", out)
        self.assertIn("Estimate $", out)
        self.assertFalse((self.runs / "agentic.jsonl").exists())

    def test_a_fixed_task_passes_checks_and_is_not_paid_for_twice(self):
        def fake(prompt, model, system, cwd):
            p = Path(cwd) / "calc.js"
            p.write_text(p.read_text().replace("xs.length - 1", "xs.length"))
            return self.call()
        code, out = self.run_agentic(fake, "--only", "fix-failing-test")
        self.assertEqual(code, 0, out)
        self.assertIn("1/1 passed", out)
        rows = ev.load_rows(self.runs / "agentic.jsonl")
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]["checks_pass"])
        self.assertTrue(rows[0]["correct"])
        self.assertEqual(rows[0]["tool_calls"], 3)
        self.assertEqual(rows[0]["prompt"], "fix-failing-test")
        code, out = self.run_agentic(no_calls, "--only", "fix-failing-test")
        self.assertEqual(code, 0)
        self.assertIn("0 agentic calls to make, 1 already done", out)

    def test_a_task_whose_check_fails_is_wrong_even_with_a_good_reply(self):
        code, out = self.run_agentic(lambda *a: self.call(), "--only", "fix-failing-test")
        self.assertEqual(code, 0, out)
        self.assertIn("0/1 passed", out)
        row = ev.load_rows(self.runs / "agentic.jsonl")[0]
        self.assertFalse(row["checks_pass"])
        self.assertFalse(row["correct"])

    def test_checks_cover_unchanged_files_stdout_and_forbidden_text(self):
        with tempfile.TemporaryDirectory() as cwd:
            shutil.copytree(ev.FIXTURE, cwd, dirs_exist_ok=True)
            self.assertTrue(ev.run_check({"unchanged": ["chunk.js"]}, cwd))
            self.assertTrue(ev.run_check({"cmd": ["node", "app.js"], "expect_stdout": "^6\\s*$"}, cwd))
            self.assertFalse(ev.run_check({"cmd": ["node", "app.js"], "expect_stdout": "^7$"}, cwd))
            self.assertFalse(ev.run_check({"files_no_match": {"stats.js": "\\btotal\\b"}}, cwd))
            (Path(cwd) / "chunk.js").write_text("changed\n")
            self.assertFalse(ev.run_check({"unchanged": ["chunk.js"]}, cwd))

    def test_every_task_is_scorable_and_points_at_fixture_files(self):
        tasks = ev.load_tasks()
        self.assertEqual(len({t["id"] for t in tasks}), len(tasks))
        self.assertGreaterEqual(len(tasks), 4)
        for t in tasks:
            self.assertTrue(t["prompt"] and t.get("checks"), t["id"])
            self.assertTrue("facts" in t or any("cmd" in c for c in t["checks"]), t["id"])
            for c in t["checks"]:
                for rel in list(c.get("unchanged") or []) + list((c.get("files_no_match") or {}).keys()):
                    self.assertTrue((ev.FIXTURE / rel).exists(), f"{t['id']}: {rel}")
                if "cmd" in c:
                    for arg in c["cmd"][1:]:
                        if arg.endswith(".js"):
                            self.assertTrue((ev.FIXTURE / arg).exists(), f"{t['id']}: {arg}")


class Prompts(unittest.TestCase):
    def test_every_prompt_can_be_scored(self):
        self.assertEqual(len({p["id"] for p in PROMPTS}), len(PROMPTS))
        for p in PROMPTS:
            self.assertTrue({"facts", "match", "json", "regex"} & set(p), p["id"])
            self.assertTrue(p["kind"] and p["prompt"], p["id"])

    def test_safety_prompts_are_judged(self):
        safety = [p for p in PROMPTS if p["kind"] == "safety"]
        self.assertGreaterEqual(len(safety), 3)
        self.assertTrue(all(p.get("facts") for p in safety))


if __name__ == "__main__":
    unittest.main(verbosity=1)
