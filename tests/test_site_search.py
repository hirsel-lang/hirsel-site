"""Laws of the built site's search index, checked against the sources it was built from.

Run after tools/build_site.py, against its output (the Dockerfile does):

  SITE_DIR=_site HIRSEL_REPO=PATH RELEASE_TAG=TAG python3 -m unittest tests/test_site_search.py

The oracles are the sources, read here on their own terms: the spec chapters' rule IDs, the standard
library's API-INDEX.md, the blog and gallery front matter, and the anchors the built pages really carry.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import site_search  # noqa: E402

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
    """Text with the site's typeset quotes (robot\u2019s, \u201cx\u201d) back as the straight ones the source has."""
    return re.sub("[\u2018\u2019]", "'", re.sub("[\u201c\u201d]", '"', text or ""))


def ids_of(url):
    page = SITE / url.strip("/") / "index.html" if url != "/" else SITE / "index.html"
    return set(re.findall(r'\sid="([^"]+)"', page.read_text(encoding="utf-8")))


@unittest.skipUnless((SITE / site_search.INDEX_NAME).is_file() and REPO, "needs a built site (SITE_DIR) and HIRSEL_REPO")
class SearchIndexLaws(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = (SITE / site_search.INDEX_NAME).read_bytes()
        cls.index = json.loads(cls.raw)
        cls.pages = cls.index["pages"]
        cls.by_url = {p[0]: p for p in cls.pages}
        cls.secs = [(cls.pages[s[0]][0], *s[1:]) for s in cls.index["secs"]]

    def test_every_spec_rule_is_found_at_its_own_anchor(self):
        # a rule stated as a heading or as a bold paragraph is one search hit, on its chapter, at an id the page has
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
                    self.assertIn(hits[0][1], ids_of(url))
        self.assertGreater(rules, 0)

    def test_every_std_operation_is_indexed_with_its_signature(self):
        index_md = at_ref("core/std/API-INDEX.md")
        expected = {
            mod: [op.strip() for op in ops.split(",") if op.strip()]
            for mod, ops in re.findall(r"^\| \[([\w.]+)\]\([^)]*\) \|[^|]*\|[^|]*\| ([^|]*) \|$", index_md, re.M)
        }
        self.assertTrue(expected)
        got = {mod: (anchor, flat) for mod, anchor, flat in self.index["std"]}
        std_ids = ids_of("/docs/std/")
        for mod, ops in expected.items():
            with self.subTest(module=mod):
                anchor, flat = got[mod]
                self.assertIn(anchor, std_ids)
                self.assertEqual(flat[0::2], ops)
                for sig in flat[1::2]:
                    # generics or parameters first; a body or the next declaration leaking in breaks the balance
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

    def test_every_hit_lands_on_an_id_its_page_has(self):
        ids = {}
        for url, anchor, _title, parent, *_ in self.secs:
            if url not in ids:
                ids[url] = ids_of(url)
            self.assertIn(anchor, ids[url], url)
            if parent >= 0:
                self.assertEqual(self.secs[parent][0], url)
        for url in ("/docs/", "/docs/std/", "/docs/spec/ownership/", "/blog/", "/gallery/", "/"):
            self.assertIn(url, self.by_url)

    def test_every_page_asks_for_this_exact_index(self):
        # a page naming another digest would read a stale index from a year-long cache
        want = f"/search-index.json?v={hashlib.sha256(self.raw).hexdigest()[:12]}"
        for page in sorted(SITE.rglob("*.html")):
            with self.subTest(page=str(page.relative_to(SITE))):
                text = page.read_text(encoding="utf-8")
                self.assertEqual(re.findall(r"/search-index\.json\?v=\w+", text), [want])
                self.assertIn('class="search-tg"', text)

    def test_the_index_is_a_function_of_the_pages(self):
        again = site_search.build_index(SITE, REF, REPO)
        self.assertEqual(json.dumps(again, ensure_ascii=False, separators=(",", ":")).encode(), self.raw)


if __name__ == "__main__":
    unittest.main()
