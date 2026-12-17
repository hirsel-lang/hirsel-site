"""Laws of the built site's search index (v2) and typed SiteData bundle.

Run after tools/build_site.py, against its output:
  SITE_DIR=_site HIRSEL_REPO=PATH RELEASE_TAG=TAG python3 -m unittest tests/test_site_search.py
With SITE_URL set to a server running on that output, every indexed anchor is also checked
against the served HTML.
"""
import html.parser
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import unittest
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import docs_edition  # noqa: E402
import site_data  # noqa: E402
import site_profiler  # noqa: E402
from site_checks import GALLERY_HELD  # noqa: E402

SITE = Path(os.environ.get("SITE_DIR", ROOT / "_site"))
REPO = Path(os.environ["HIRSEL_REPO"]) if os.environ.get("HIRSEL_REPO") else None
REF = os.environ.get("RELEASE_TAG", "main")
SITE_URL = os.environ.get("SITE_URL", "").rstrip("/")
RULE_HEADING = re.compile(r"^#{2,4}\s+([A-Z][A-Z0-9]*-\d+[a-z]?):\s", re.M)
RULE_PARAGRAPH = re.compile(r"^\*\*([A-Z][A-Z0-9]*-\d+[a-z]?)\.\s", re.M)
FENCE = re.compile(r"^(```|~~~).*?^\1", re.M | re.S)
STD_ROW = re.compile(r"^\| \[([\w./]+)\]\([^)]*\) \|[^|]*\|[^|]*\| ([^|]*) \|$", re.M)


def at_ref(rel):
    if REF == "main":
        return (REPO / rel).read_text(encoding="utf-8")
    return subprocess.run(["git", "show", f"{REF}:{rel}"], cwd=REPO, check=True, capture_output=True).stdout.decode()


def front_title(path):
    return re.search(r'^title\s*=\s*"(.*)"\s*$', path.read_text(encoding="utf-8"), re.M).group(1)


def untypeset(text):
    return re.sub("[‘’]", "'", re.sub("[“”]", '"', text or ""))


class Ids(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name == "id" and value:
                self.ids.add(value)


@unittest.skipUnless((SITE / site_data.INDEX_NAME).is_file() and REPO, "needs a built site (SITE_DIR) and HIRSEL_REPO")
class SearchIndexLaws(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = json.loads((SITE / site_data.INDEX_NAME).read_bytes())
        cls.pages = cls.index["p"]
        cls.by_url = {p[0]: p for p in cls.pages}
        # (page url, anchor, title, excerpt, terms, flags, rule_id, sym)
        cls.entries = [(cls.pages[e[0]][0], *e[1:]) for e in cls.index["e"]]

    def test_zero_python_generated_html_files(self):
        # The only static HTML is the docs editions, the Hirsel server's own output frozen by
        # digest in editions/TAG/manifest.json, and the profiler viewer, the docs checkout's own
        # page; both are copied byte for byte.
        frozen = {f"docs/{tag}/{name}" for tag, manifest, _ in docs_edition.editions()
                  for name in manifest["files"] if name.endswith(".html")}
        if REPO is not None and (SITE / site_profiler.FILE).read_bytes() == site_profiler.read(REPO, REF):
            frozen.add(site_profiler.FILE)
        self.assertEqual(sorted(str(p.relative_to(SITE)) for p in SITE.rglob("*.html")
                                if str(p.relative_to(SITE)) not in frozen), [])
        self.assertTrue((SITE / "data" / "site-data.json").is_file())

    def test_no_held_gallery_entry_is_indexed(self):
        for url, anchor, *_ in self.entries:
            with self.subTest(url=url, anchor=anchor):
                self.assertIsNone(GALLERY_HELD.search(f"{url}#{anchor}" if anchor else url))

    def test_every_spec_rule_is_indexed_once_on_its_chapter(self):
        chapters = subprocess.run(
            ["git", "ls-tree", "--name-only", f"{REF}:docs/spec"] if REF != "main" else ["ls", "docs/spec"],
            cwd=REPO, check=True, capture_output=True, text=True,
        ).stdout.split()
        found = {}
        for url, anchor, title, _excerpt, _terms, _flags, rule_id, _sym in self.entries:
            m = re.match(r"([A-Z][A-Z0-9]*-\d+[a-z]?)[:.]\s", title + " ")
            if m:
                self.assertEqual(rule_id, m.group(1), f"{url}#{anchor}")
                found.setdefault(m.group(1), []).append((url, anchor))
        rules = 0
        for name in chapters:
            if not name.endswith(".md"):
                continue
            text = FENCE.sub("", at_ref(f"docs/spec/{name}"))
            url = f"/docs/spec/{name[:-3]}/"
            for rule in RULE_HEADING.findall(text) + RULE_PARAGRAPH.findall(text):
                rules += 1
                with self.subTest(rule=rule):
                    hits = [hit for hit in found.get(rule, []) if hit[0] == url]
                    self.assertEqual(len(hits), 1, f"{rule} on {url}: {found.get(rule)}")
        self.assertGreater(rules, 0)

    def test_every_std_operation_is_indexed_on_its_module_page(self):
        expected = {
            mod: [op.strip() for op in ops.split(",") if op.strip()]
            for mod, ops in STD_ROW.findall(at_ref("core/std/API-INDEX.md"))
        }
        self.assertTrue(expected)
        ops_by_url = {}
        for url, anchor, _title, _excerpt, _terms, _flags, _rule, sym in self.entries:
            if anchor.startswith("op-"):
                ops_by_url.setdefault(url, []).append((anchor, sym))
        for mod, ops in expected.items():
            with self.subTest(module=mod):
                self.assertIn(f"/docs/std/{mod}/", self.by_url)
                self.assertEqual(ops_by_url.get(f"/docs/std/{mod}/", []), [(f"op-{op}", op) for op in ops])

    def test_operation_excerpts_retain_the_complete_search_text(self):
        pages = json.loads((SITE / "data" / "site-data.json").read_bytes())["doc_pages"]
        expected = {
            (page["route"], "op-" + op["name"]): site_data.excerpt(
                op["name"] + site_data.flat_signature(op["signature"])
            )
            for page in pages for op in page["ops"]
        }
        self.assertTrue(expected)
        actual = {
            (url, anchor): symbol + suffix
            for url, anchor, _, suffix, _, flags, _, symbol in self.entries
            if flags & site_data.FLAG_CODE and anchor.startswith("op-")
        }
        self.assertEqual(actual, expected)

    def test_every_post_and_gallery_entry_is_indexed_under_its_title(self):
        for post in sorted((ROOT / "content" / "blog").glob("*.md")):
            with self.subTest(post=post.stem):
                page = self.by_url[f"/blog/{post.stem}/"]
                self.assertEqual(untypeset(page[1]), front_title(post))
                self.assertEqual(page[2], "blog")
        gallery = {anchor: title for url, anchor, title, *_ in self.entries if url == "/gallery/"}
        for entry in sorted((ROOT / "content" / "gallery").glob("*.md")):
            with self.subTest(entry=entry.stem):
                self.assertEqual(untypeset(gallery.get(entry.stem)), front_title(entry))
                if (ROOT / "content" / "gallery" / entry.stem / "page.html").is_file():
                    self.assertEqual(self.by_url[f"/gallery/{entry.stem}/"][2], "gallery")

    @unittest.skipUnless(SITE_URL, "needs SITE_URL, a server running on SITE_DIR")
    def test_every_indexed_anchor_is_an_id_on_the_served_page(self):
        wanted = {}
        for url, anchor, *_ in self.entries:
            if anchor:
                wanted.setdefault(url, set()).add(anchor)
        for url, anchors in sorted(wanted.items()):
            with self.subTest(url=url):
                with urllib.request.urlopen(SITE_URL + url) as reply:
                    parser = Ids()
                    parser.feed(reply.read().decode("utf-8"))
                self.assertEqual(sorted(anchors - parser.ids), [])

    def test_task_map_reaches_the_same_guides_from_the_web_and_agent_index(self):
        if not at_ref("docs/index.md").startswith("# Hirsel task map"):
            self.assertNotIn("/docs/tasks/", self.by_url)
            return
        self.assertIn("/docs/tasks/", self.by_url)
        for name in ("llms.txt", "llms-full.txt"):
            text = (SITE / name).read_text()
            self.assertIn("https://hirsel.ai/docs/tasks.md", text)
            self.assertIn("`hirsel explain index`", text)
        tasks = (SITE / "docs/tasks.md").read_text()
        self.assertIn("[`guide/places`](https://hirsel.ai/docs/places.md)", tasks)
        self.assertIn("https://hirsel.ai/docs/spec/cli.md#dev-loop", tasks)
        self.assertIn("RUNNER-SPEC.md#126-claimed-work", tasks)

    def test_sitemap_xml_valid_and_complete(self):
        sitemap_path = SITE / "sitemap.xml"
        self.assertTrue(sitemap_path.is_file(), "missing built sitemap.xml")
        root = ET.parse(sitemap_path).getroot()
        ns = "http://www.sitemaps.org/schemas/sitemap/0.9"
        self.assertEqual(root.tag, f"{{{ns}}}urlset")
        locs = [el.text.strip() for el in root.findall(f"{{{ns}}}url/{{{ns}}}loc") if el.text]
        self.assertEqual(len(locs), len(set(locs)), "duplicate <loc> entries in sitemap.xml")
        loc_set = set(locs)
        for url in self.by_url:
            self.assertIn(f"https://hirsel.ai{url}", loc_set)
        robots = (SITE / "robots.txt").read_text(encoding="utf-8")
        self.assertIn("Sitemap: https://hirsel.ai/sitemap.xml", robots)

    def test_releases_latest_tag_matches_bootstrap(self):
        site_data_json = json.loads((SITE / "data" / "site-data.json").read_text(encoding="utf-8"))
        bootstrap_tag = (ROOT / "releases" / "bootstrap-tag").read_text(encoding="utf-8").strip()
        self.assertEqual(site_data_json["releases"]["latest_tag"], bootstrap_tag)

    def test_comparison_tables_are_indexed_on_why(self):
        why_terms = " ".join(
            f"{title} {excerpt} {terms}".lower()
            for url, _anchor, title, excerpt, terms, *_ in self.entries
            if url == "/why/"
        )
        for name in ("spacetimedb", "temporal", "convex"):
            with self.subTest(name=name):
                self.assertIn(name, why_terms)


if __name__ == "__main__":
    unittest.main()
