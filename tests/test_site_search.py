"""Laws of the built site's search index and typed SiteData bundle.

Run after tools/build_site.py, against its output:
  SITE_DIR=_site HIRSEL_REPO=PATH RELEASE_TAG=TAG python3 -m unittest tests/test_site_search.py
"""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import site_data  # noqa: E402

SITE = Path(os.environ.get("SITE_DIR", ROOT / "_site"))
REPO = Path(os.environ["HIRSEL_REPO"]) if os.environ.get("HIRSEL_REPO") else None
REF = os.environ.get("RELEASE_TAG", "main")
RULE_HEADING = re.compile(r"^#{2,4}\s+([A-Z][A-Z0-9]*-\d+[a-z]?):\s", re.M)
RULE_PARAGRAPH = re.compile(r"^\*\*([A-Z][A-Z0-9]*-\d+[a-z]?)\.\s", re.M)
FENCE = re.compile(r"^(```|~~~).*?^\1", re.M | re.S)


def at_ref(rel):
    if REF == "main":
        return (REPO / rel).read_text(encoding="utf-8")
    return subprocess.run(["git", "show", f"{REF}:{rel}"], cwd=REPO, check=True, capture_output=True).stdout.decode()


def front_title(path):
    return re.search(r'^title\s*=\s*"(.*)"\s*$', path.read_text(encoding="utf-8"), re.M).group(1)


def untypeset(text):
    return re.sub("[\u2018\u2019]", "'", re.sub("[\u201c\u201d]", '"', text or ""))


@unittest.skipUnless((SITE / site_data.INDEX_NAME).is_file() and REPO, "needs a built site (SITE_DIR) and HIRSEL_REPO")
class SearchIndexLaws(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = (SITE / site_data.INDEX_NAME).read_bytes()
        cls.index = json.loads(cls.raw)
        cls.pages = cls.index["pages"]
        cls.by_url = {p[0]: p for p in cls.pages}
        cls.secs = [(cls.pages[s[0]][0], *s[1:]) for s in cls.index["secs"]]

    def test_zero_python_generated_html_files(self):
        self.assertEqual(list(SITE.rglob("*.html")), [])
        self.assertTrue((SITE / "data" / "site-data.json").is_file())

    def test_every_spec_rule_is_indexed(self):
        chapters = subprocess.run(
            ["git", "ls-tree", "--name-only", f"{REF}:docs/spec"] if REF != "main" else ["ls", "docs/spec"],
            cwd=REPO, check=True, capture_output=True, text=True,
        ).stdout.split()
        found = {}
        for url, anchor, title, *_ in self.secs:
            m = re.match(r"([A-Z][A-Z0-9]*-\d+[a-z]?)[:.]\s", title + " ")
            if m:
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

    def test_every_std_operation_is_indexed_with_its_signature(self):
        index_md = at_ref("core/std/API-INDEX.md")
        expected = {
            mod: [op.strip() for op in ops.split(",") if op.strip()]
            for mod, ops in re.findall(r"^\| \[([\w.]+)\]\([^)]*\) \|[^|]*\|[^|]*\| ([^|]*) \|$", index_md, re.M)
        }
        self.assertTrue(expected)
        got = {mod: (anchor, flat) for mod, anchor, flat in self.index["std"]}
        for mod, ops in expected.items():
            with self.subTest(module=mod):
                _anchor, flat = got[mod]
                self.assertEqual(flat[0::2], ops)
                for sig in flat[1::2]:
                    self.assertRegex(sig, r"^[\[(]")
                    if not sig.endswith("…"):
                        self.assertEqual(sig.count("("), sig.count(")"), sig)
                        self.assertNotIn("{", sig)

    def test_every_post_and_gallery_entry_is_indexed_under_its_title(self):
        for post in sorted((ROOT / "content" / "blog").glob("*.md")):
            with self.subTest(post=post.stem):
                page = self.by_url[f"/blog/{post.stem}/"]
                self.assertEqual(untypeset(page[1]), front_title(post))
                self.assertEqual(page[3], "blog")
        gallery = {anchor: title for url, anchor, title, *_ in self.secs if url == "/gallery/"}
        for entry in sorted((ROOT / "content" / "gallery").glob("*.md")):
            with self.subTest(entry=entry.stem):
                self.assertEqual(untypeset(gallery.get(entry.stem)), front_title(entry))
                if (ROOT / "content" / "gallery" / entry.stem / "page.html").is_file():
                    self.assertEqual(self.by_url[f"/gallery/{entry.stem}/"][3], "gallery")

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


if __name__ == "__main__":
    unittest.main()
