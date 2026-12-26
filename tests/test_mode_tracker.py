"""Tests for tldr-mode-tracker.js prompt parsing.

Drives the UserPromptSubmit hook with real prompts over stdin against an
isolated CLAUDE_CONFIG_DIR and asserts the flag-file state (and per-turn
reinforcement output) afterwards.

Scope: only behaviors that TLDR's mode-tracker actually implements are
asserted here. TLDR recognizes a deliberately narrow trigger set:

  activate  — "activate tldr", "turn on tldr mode", "talk like tldr",
              bare "tldr mode", and the /tldr[:tldr]-* slash commands.
  deactivate — "stop/disable/deactivate/turn off tldr" at the start of a
              sentence or clause, "turn tldr off", "tldr off", and the phrase
              "normal mode" at the start; plus "/tldr off".

tests/test_tldr_modes.js lists the phrases that must not count, including
questions about how to switch levels and examples of commands.
"""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
TRACKER = REPO_ROOT / "src" / "hooks" / "tldr-mode-tracker.js"


class ModeTrackerTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="tldr-tracker-")
        self.claude_dir = Path(self._tmp.name) / ".claude"
        self.claude_dir.mkdir(parents=True)
        self.flag = self.claude_dir / ".tldr-active"

    def tearDown(self):
        self._tmp.cleanup()

    def send(self, prompt):
        # Fully isolate default-mode resolution: no env override, an empty HOME
        # and config dir so getDefaultMode() falls through to "ultra".
        env = os.environ.copy()
        env.pop("TLDR_DEFAULT_MODE", None)
        env.pop("XDG_CONFIG_HOME", None)
        env["HOME"] = self._tmp.name
        env["USERPROFILE"] = self._tmp.name
        env["APPDATA"] = self._tmp.name
        env["CLAUDE_CONFIG_DIR"] = str(self.claude_dir)
        return subprocess.run(
            ["node", str(TRACKER)],
            cwd=REPO_ROOT,
            env=env,
            input=json.dumps({"prompt": prompt}),
            text=True,
            capture_output=True,
            check=True,
        )

    def flag_value(self):
        return self.flag.read_text() if self.flag.exists() else None

    # ── deactivation (word orders TLDR supports) ─────────────────────────

    def test_turn_off_tldr_deactivates(self):
        self.flag.write_text("full")
        self.send("turn off tldr")
        self.assertIsNone(self.flag_value())

    def test_stop_tldr_deactivates(self):
        self.flag.write_text("ultra")
        self.send("stop tldr")
        self.assertIsNone(self.flag_value())

    def test_normal_mode_deactivates(self):
        self.flag.write_text("full")
        self.send("normal mode")
        self.assertIsNone(self.flag_value())

    def test_back_to_normal_mode_deactivates(self):
        self.flag.write_text("full")
        self.send("back to normal mode please")
        self.assertIsNone(self.flag_value())

    # ── natural-language activation ──────────────────────────────────────

    def test_activate_tldr_activates(self):
        self.send("activate tldr")
        self.assertEqual(self.flag_value(), "ultra")

    def test_turn_on_tldr_mode_activates(self):
        self.send("turn on tldr mode")
        self.assertEqual(self.flag_value(), "ultra")

    def test_talk_like_tldr_activates(self):
        self.send("talk like tldr")
        self.assertEqual(self.flag_value(), "ultra")

    def test_only_direct_requests_change_the_saved_level(self):
        self.flag.write_text("lite")
        for prompt in ["How do I activate TLDR?", "Example: stop tldr", "```\nstop tldr\n```"]:
            self.send(prompt)
            self.assertEqual(self.flag_value(), "lite")
        self.send("Can you activate TLDR?")
        self.assertEqual(self.flag_value(), "ultra")

    def test_bare_tldr_mode_activates(self):
        self.send("tldr mode")
        self.assertEqual(self.flag_value(), "ultra")

    # ── slash commands ───────────────────────────────────────────────────

    def test_slash_tldr_level_switch(self):
        self.send("/tldr ultra")
        self.assertEqual(self.flag_value(), "ultra")

    def test_slash_tldr_off(self):
        self.flag.write_text("full")
        self.send("/tldr off")
        self.assertIsNone(self.flag_value())

    def test_stop_tldr_deactivates_independent_mode(self):
        self.flag.write_text("ultra")
        self.send("stop tldr")
        self.assertIsNone(self.flag_value())
        # Nothing resurrects the mode on a later ordinary prompt (TLDR keeps no
        # saved prior level).
        self.send("ordinary follow-up question")
        self.assertIsNone(self.flag_value())

    # ── per-turn reinforcement ───────────────────────────────────────────

    def test_reinforcement_emitted_for_active_mode(self):
        self.send("/tldr ultra")
        r = self.send("ordinary follow-up question")
        self.assertEqual(self.flag_value(), "ultra")
        self.assertIn("TLDR MODE ACTIVE (ultra)", r.stdout)


if __name__ == "__main__":
    unittest.main()
