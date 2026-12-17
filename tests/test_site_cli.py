"""Generated CLI copy checked against the release binary used for the site build."""

import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import site_checks  # noqa: E402
import site_data  # noqa: E402
import site_routes  # noqa: E402
import site_sync  # noqa: E402


class SiteCliTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.out = Path(scratch.name)
        self.repo = Path(os.environ["HIRSEL_REPO"])
        self.hirsel = os.environ.get("HIRSEL", "hirsel")

    def check(self, data=None, repo=None):
        return site_checks.check_site_cli_commands(
            self.out, data or {}, repo or self.repo, self.hirsel,
        )

    def test_unknown_nested_command_and_retired_copy_are_refused(self):
        (self.out / "llms-full.txt").write_text(
            "```sh\n"
            "$ HIRSEL_MODE=sample hirsel tape no-such-subcommand capture.hrt\n"
            "hirsel primer\n"
            "```\n"
            "Use `hirsel replay capture.hrt`.\n"
            "```text\n"
            "hirsel.toml\n"
            "```\n",
            encoding="utf-8",
        )
        data = {"inlines": site_data.parse_inlines("Use `hirsel tape replay capture.hrt`.", "main")}
        errors = self.check(data)
        self.assertTrue(any("invalid subcommand 'tape no-such-subcommand'" in e for e in errors), errors)
        for retired in ("hirsel primer", "hirsel replay", "hirsel.toml"):
            with self.subTest(retired=retired):
                self.assertTrue(any(f"retired Hirsel spelling {retired!r}" in e for e in errors), errors)

    def test_marked_references_and_current_commands(self):
        source = (
            "For `TAPE`, the spec describes `hirsel replay --candidate`<!-- doc-ref: planned -->.\n"
            "Old `app` projects used `hirsel.toml`<!-- doc-ref: historical -->.\n"
            "Use `hirsel explain primer` with `hirsel.hcfg`.\n"
            "A fence labeled `` ```hirsel unbuilt `` contains Hirsel source.\n"
        )
        generated = site_sync.rewrite_links(source, lambda href: href)
        inlines = site_data.parse_inlines(source.strip(), "main")
        rendered = site_data.inlines_plain(inlines)
        for text in (generated, rendered):
            self.assertIn(" (planned)", text)
            self.assertIn(" (historical)", text)
        (self.out / "guide.md").write_text(
            generated + "\n```sh\nhirsel tape replay --never-forward-this FILE && touch marker\n```\n",
            encoding="utf-8",
        )
        self.assertEqual(self.check({"inlines": inlines}), [])

    def test_current_discovery_copy_and_frozen_editions(self):
        stale = (
            "Use `hirsel explain primer` and `hirsel laws check`.\n"
            "Try `hirsel docs search OWN-7` (planned).\n"
        )
        errors = self.check_current_copy(stale)
        for message in (
            "stale agent instruction 'hirsel laws check'",
            "stale agent instruction 'hirsel explain primer'",
            "shipped command marked planned: 'hirsel docs search OWN-7'",
        ):
            self.assertTrue(any(message in error for error in errors), errors)
        frozen = self.out / "docs" / "v0.4.4-pre" / "old.md"
        frozen.parent.mkdir(parents=True)
        frozen.write_text(stale)
        fallback = "On earlier releases without `hirsel docs`, run `hirsel explain primer` offline."
        self.assertEqual(self.check_current_copy(fallback), [])

    def check_current_copy(self, copy):
        (self.out / "guide.md").write_text(copy + "\nRead `hirsel docs show guide/primer`.\n")
        return self.check({"ref_name": "main"})

    def test_agent_index_follows_available_guides(self):
        extra = site_routes.Route("/docs/new/", "docs/NEW.md", "/docs/new.md", "Start", 8, False, "guide", "New guide")
        man = site_routes.Manifest("main", pending=[extra])
        self.assertNotIn(extra.alt, site_sync.llms_header(man))
        man.routes.append(man.pending.pop())
        header = site_sync.llms_header(man)
        self.assertIn("[New guide](https://hirsel.ai/docs/new.md)", header)
        intro = header.split("##", 1)[0]
        for command in ("hirsel help", "hirsel docs search QUERY", "hirsel docs show ID", "hirsel explain primer"):
            self.assertIn(f"`{command}`", intro)

    def test_agent_byte_budgets_include_multibyte_text(self):
        for name, limit in (("llms.txt", 7_000), ("llms-full.txt", 45_000)):
            (self.out / name).write_bytes("é".encode() * (limit // 2))
        self.assertEqual(site_checks.check_agent_budgets(self.out), [])
        for name in ("llms.txt", "llms-full.txt"):
            with (self.out / name).open("ab") as stream:
                stream.write(b"x")
        self.assertEqual(len(site_checks.check_agent_budgets(self.out)), 2)

    def test_release_refusal_fails_even_when_source_lists_the_command(self):
        cli_table = self.out / "input" / "crates" / "hirsel-cli-args" / "src" / "lib.rs"
        cli_table.parent.mkdir(parents=True)
        cli_table.write_text(
            'commands! {\n'
            '  "tape", "tape <no-such-subcommand>", "Tape"; Namespace: ();\n'
            '  "tape no-such-subcommand", "tape no-such-subcommand", "Fake"; Test: ();\n'
            '}\n',
            encoding="utf-8",
        )
        (self.out / "guide.md").write_text(
            "```sh\nhirsel tape no-such-subcommand --ignored FILE\n```\n", encoding="utf-8",
        )
        errors = self.check(repo=self.out / "input")
        self.assertTrue(any("hirsel tape no-such-subcommand --help exited 2" in e for e in errors), errors)
