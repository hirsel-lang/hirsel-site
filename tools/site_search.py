#!/usr/bin/env python3
"""Site search: the index, the command palette and its header trigger.

The index is read off the built site, so every hit names a page and an anchor that are really
served. Each HTML page gives one entry: its first <h1> (or <title>) and its meta description.
Inside <main>, each heading with an id gives one (a heading's own "#" link names its anchor when
it has one), and so does each spec rule paragraph (<p class="rule" id>, a paragraph that opens
with **RULE-N.**). An entry keeps its parent heading, the first words of its text and the code
terms it shows. The standard library rows of /docs/std/ give one entry per module and per
operation, with the operation's signature read from core/std/<module>.hirsel in the Hirsel
checkout (HIRSEL_REPO) at the release.

The palette's script, styles and trigger live here too. tools/site_docs_theme.py puts them on
every generated page. The homepage is hand-written, so this tool writes three regions into
site/index.html, each between its own markers: the styles, the trigger and the script.

The pages ask for /search-index.json?v=unversioned. Writing the index stamps its digest into
every page in place of `unversioned`, so a deploy never reads a stale index from a cache; the
build fails if a page does not carry the palette exactly once.

  site_search.py [--check]
      Write (or check) the homepage's regions.
  site_search.py --out-dir DIR [--release-tag TAG]
      Write DIR/search-index.json from the built pages in DIR and stamp its digest into them.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import subprocess
import sys
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path

HTML = Path(__file__).resolve().parents[1] / "site" / "index.html"
INDEX_NAME = "search-index.json"
INDEX_URL = f"/{INDEX_NAME}?v=unversioned"
EXCERPT = 150
TERMS_PER_SECTION = 8
SIG_MAX = 120
RULE_RE = re.compile(r"^([A-Z][A-Z0-9]*-\d+[a-z]?)[:.]\s")

# ---------------------------------------------------------------- the index


@dataclass
class Section:
    anchor: str
    title: str
    level: int
    parent: int
    text: list[str] = field(default_factory=list)
    size: int = 0
    terms: list[str] = field(default_factory=list)


BLOCKS = {"p", "li", "div", "td", "th", "dd", "dt", "blockquote", "section", "ul", "ol", "tr", "table"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
SKIP_TAGS = {
    "script", "style", "svg", "button", "nav", "aside", "footer", "pre", "fieldset", "noscript",
    "template", "form", "select", "textarea", "label", "figure", "dialog", "table",
}
SKIP_CLASSES = {"code-block", "anchor", "sidenote", "part-no", "post-meta", "sn-no", "doc-pager", "std-controls", "tags"}


def squash(text: str) -> str:
    return " ".join(text.split())


def excerpt(parts: list[str]) -> str:
    text = squash("".join(parts))
    if len(text) <= EXCERPT:
        return text
    cut = text[:EXCERPT].rsplit(" ", 1)[0].rstrip(",;:(")
    return cut + "…"


class PageParser(HTMLParser):
    """Collects a built page's title, description, <h1> and its sections in document order."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.description = ""
        self.h1 = ""
        self.sections: list[Section] = []
        self._stack: list[tuple[str, bool]] = []
        self._skip = 0
        self._main = 0
        self._in_title = False
        self._heading: dict | None = None
        self._h1: list[str] | None = None
        self._rule_strong: list[str] | None = None
        self._rule_pending: Section | None = None
        self._code: list[str] | None = None
        self._open: dict[int, int] = {}

    # the nearest open section above `level`
    def _parent(self, level: int) -> int:
        best = -1
        for lv, idx in self._open.items():
            if lv < level and (best < 0 or self.sections[idx].level > self.sections[best].level or idx > best):
                if best < 0 or lv >= self.sections[best].level:
                    best = idx
        return best

    def _add(self, anchor: str, title: str, level: int) -> Section:
        sec = Section(anchor=anchor, title=title, level=level, parent=self._parent(level))
        self.sections.append(sec)
        for lv in [lv for lv in self._open if lv >= level]:
            del self._open[lv]
        self._open[level] = len(self.sections) - 1
        return sec

    def handle_starttag(self, tag: str, attrs_list) -> None:
        attrs = dict(attrs_list)
        if tag == "title" and not self.title:
            self._in_title = True
        if tag == "meta" and attrs.get("name") == "description":
            self.description = attrs.get("content") or ""
        if tag in VOID:
            return
        classes = set((attrs.get("class") or "").split())
        skip = self._skip > 0 or tag in SKIP_TAGS or bool(classes & SKIP_CLASSES)
        if self._heading is not None and tag == "a" and "anchor" in classes:
            href = attrs.get("href") or ""
            if href.startswith("#") and len(href) > 1:
                self._heading["anchor"] = href[1:]
        self._stack.append((tag, skip))
        if skip:
            self._skip += 1
            return
        if tag == "main":
            self._main += 1
        if not self._main:
            return
        if tag == "h1" and not self.h1 and self._h1 is None:
            self._h1 = []
        elif tag in ("h2", "h3", "h4") and attrs.get("id") and self._heading is None:
            level = 1 if "part-title" in classes else int(tag[1])
            self._heading = {"tag": tag, "id": attrs["id"], "anchor": "", "level": level, "text": []}
        elif tag == "p" and "rule" in classes and attrs.get("id"):
            self._rule_pending = self._add(attrs["id"], "", 5)
            self._rule_strong = None
        elif tag == "strong" and self._rule_pending is not None and not self._rule_pending.title and self._rule_strong is None:
            self._rule_strong = []
        elif tag == "code" and self._heading is None:
            self._code = []

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False
        if tag in VOID:
            return
        while self._stack:
            open_tag, skip = self._stack.pop()
            if skip:
                self._skip -= 1
            else:
                self._close(open_tag)
            if open_tag == tag:
                break

    def _close(self, tag: str) -> None:
        if tag in BLOCKS and self.sections and self._main:
            self.sections[-1].text.append(" ")
        if tag == "main":
            self._main -= 1
        elif tag == "h1" and self._h1 is not None:
            self.h1 = squash("".join(self._h1))
            self._h1 = None
        elif self._heading is not None and tag == self._heading["tag"]:
            h = self._heading
            self._heading = None
            title = squash("".join(h["text"]))
            if title:
                self._add(h["anchor"] or h["id"], title, h["level"])
        elif tag == "strong" and self._rule_strong is not None and self._rule_pending is not None:
            self._rule_pending.title = squash("".join(self._rule_strong)).rstrip(".")
            self._rule_strong = None
        elif tag == "p" and self._rule_pending is not None:
            self._rule_pending = None
        elif tag == "code" and self._code is not None:
            term = squash("".join(self._code))
            self._code = None
            if self.sections and 3 <= len(term) <= 48:
                terms = self.sections[-1].terms
                if term not in terms and len(terms) < TERMS_PER_SECTION:
                    terms.append(term)

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data
        if self._skip or not self._main:
            return
        if self._h1 is not None:
            self._h1.append(data)
            return
        if self._heading is not None:
            self._heading["text"].append(data)
            return
        if self._rule_strong is not None:
            self._rule_strong.append(data)
            return
        if self._code is not None:
            self._code.append(data)
        if self.sections:
            sec = self.sections[-1]
            if sec.size < EXCERPT * 2:
                sec.text.append(data)
                sec.size += len(data)


# where a page sits: (URL prefix, crumb, kind); the first match wins
PLACES = (
    ("/docs/spec/", "Spec", "spec"),
    ("/docs/std/", "Stdlib", "std"),
    ("/docs/", "Docs", "docs"),
    ("/blog/", "Blog", "blog"),
    ("/gallery/", "Gallery", "gallery"),
    ("/releases/", "Releases", "docs"),
    ("/", "Home", "home"),
)
STD_ROW_RE = re.compile(r'<tr id="([^"]+)" data-mod="([^"]+)"[^>]*>.*?<td class="ops-cell">([^<]*)</td>', re.S)


def page_url(rel: Path) -> str:
    parts = rel.parts
    if parts[-1] == "index.html":
        return "/" + "".join(p + "/" for p in parts[:-1])
    return "/" + "/".join(parts)


def read_std_source(module: str, ref: str, repo: Path) -> str:
    rel = f"core/std/{module.replace('.', '/')}.hirsel"
    if ref == "main":
        path = repo / rel
        return path.read_text(encoding="utf-8") if path.is_file() else ""
    proc = subprocess.run(["git", "show", f"{ref}:{rel}"], cwd=repo, capture_output=True)
    return proc.stdout.decode("utf-8") if proc.returncode == 0 else ""


PUB_FN_RE = re.compile(r"^[ \t]*pub fn\s+([a-z_][a-z0-9_]*)", re.M)


def signatures(source: str) -> dict[str, str]:
    """Each `pub fn`'s generics, parameters, result and effects: the text up to its body's `{`."""
    out: dict[str, str] = {}
    for m in PUB_FN_RE.finditer(source):
        depth, j = 0, m.end()
        while j < len(source):
            c = source[j]
            if c in "([":
                depth += 1
            elif c in ")]":
                depth -= 1
            elif depth == 0 and c in "{;":
                break
            j += 1
        sig = squash(source[m.end():j])
        if len(sig) > SIG_MAX:
            sig = sig[: SIG_MAX - 1].rstrip() + "…"
        out.setdefault(m.group(1), sig)
    return out


def build_index(out_dir: Path, ref: str, repo: Path | None) -> dict:
    pages: list[list] = []
    secs: list[list] = []
    std: list[list] = []
    for path in sorted(out_dir.rglob("*.html")):
        rel = path.relative_to(out_dir)
        url = page_url(rel)
        text = path.read_text(encoding="utf-8")
        parser = PageParser()
        parser.feed(text)
        parser.close()
        crumb, kind = next((c, k) for prefix, c, k in PLACES if url.startswith(prefix))
        title = parser.h1 or parser.title.split(" — ")[0].strip()
        if not title:
            sys.exit(f"site_search: {rel} has no <h1> or <title>")
        leaf = url.rstrip("/").count("/") > (1 if kind in ("blog", "gallery") else 2 if kind != "home" else 0)
        trail = f"{crumb} › {title}" if leaf else crumb
        page_no = len(pages)
        pages.append([url, title, crumb, kind, squash(parser.description), trail])
        base = len(secs)
        for sec in parser.sections:
            parent = base + sec.parent if sec.parent >= 0 else -1
            if not sec.title:
                sys.exit(f"site_search: {rel}#{sec.anchor} has no title")
            secs.append([page_no, sec.anchor, sec.title, parent, excerpt(sec.text), " ".join(sec.terms)])
        if url == "/docs/std/":
            if repo is None:
                sys.exit("site_search: the standard library's signatures need HIRSEL_REPO")
            for anchor, module, ops in STD_ROW_RE.findall(text):
                module, ops = html.unescape(module), html.unescape(ops)
                sigs = signatures(read_std_source(module, ref, repo))
                flat: list[str] = []
                for op in (o.strip() for o in ops.split(",")):
                    if op:
                        flat += [op, sigs.get(op, "")]
                std.append([module, anchor, flat])
    return {"v": 1, "pages": pages, "secs": secs, "std": std}


def check_index(index: dict) -> list[str]:
    """The laws of a written index: what a reader can search for is there, and points somewhere."""
    errors: list[str] = []
    kinds = {p[3] for p in index["pages"]}
    for kind in ("home", "docs", "spec", "std", "blog", "gallery"):
        if kind not in kinds:
            errors.append(f"no {kind} page indexed")
    rules = [s for s in index["secs"] if RULE_RE.match(s[2] + " ")]
    if len(rules) < 100:
        errors.append(f"only {len(rules)} spec rules indexed")
    if not index["std"]:
        errors.append("no standard library module indexed")
    for module, anchor, flat in index["std"]:
        if not flat or "" in flat[1::2]:
            errors.append(f"std.{module}: an operation has no signature")
    for page_no, anchor, title, parent, _x, _w in index["secs"]:
        if not anchor or (parent >= 0 and index["secs"][parent][0] != page_no):
            errors.append(f"{index['pages'][page_no][0]}#{anchor}: bad anchor or parent")
    return errors


def write_index(out_dir: Path, ref: str, repo: Path | None) -> None:
    index = build_index(out_dir, ref, repo)
    errors = check_index(index)
    if errors:
        for error in errors:
            print(f"site_search: {error}", file=sys.stderr)
        sys.exit(f"site_search: {len(errors)} breach(es)")
    data = json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    (out_dir / INDEX_NAME).write_bytes(data)
    stamp = f"/{INDEX_NAME}?v={hashlib.sha256(data).hexdigest()[:12]}"
    for path in sorted(out_dir.rglob("*.html")):
        text = path.read_text(encoding="utf-8")
        if text.count(INDEX_URL) != 1:
            sys.exit(f"site_search: {path.relative_to(out_dir)} carries the palette {text.count(INDEX_URL)} times, not once")
        path.write_text(text.replace(INDEX_URL, stamp), encoding="utf-8")
    ops = sum(len(flat) // 2 for _m, _a, flat in index["std"])
    rules = sum(1 for s in index["secs"] if RULE_RE.match(s[2] + " "))
    print(
        f"site_search: {len(data):,} bytes; {len(index['pages'])} pages, {len(index['secs'])} sections "
        f"({rules} rules), {len(index['std'])} std modules, {ops} operations",
        file=sys.stderr,
    )


# ---------------------------------------------------------------- the palette

SEARCH_ICON = (
    '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" '
    'stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4 14 14"/></svg>'
)

SEARCH_TRIGGER_HTML = (
    '<button class="search-tg" type="button" aria-haspopup="dialog" aria-label="Search the site" '
    f'title="Search the site">{SEARCH_ICON}<span class="lbl">Search docs…</span><kbd>⌘K</kbd></button>'
)

SEARCH_CSS = """
.search-tg{display:inline-flex;align-items:center;gap:8px;flex:none;height:32px;min-width:212px;padding:0 5px 0 11px;
  border:1px solid var(--rule);border-radius:999px;background:rgb(var(--cream-rgb) / .55);color:var(--mute);
  font:500 var(--fs-small)/1 var(--sans);cursor:pointer;
  transition:color var(--t-state) var(--ease),border-color var(--t-state) var(--ease),background-color var(--t-state) var(--ease),transform var(--t-press) var(--ease)}
.search-tg:hover,.search-tg:focus-visible{color:var(--ink);border-color:var(--rule-strong);background:rgb(var(--ink-rgb) / .035)}
.search-tg:active{transform:scale(.98)}
.search-tg svg{width:14px;height:14px;flex:none;display:block}
.search-tg .lbl{flex:1;text-align:left;white-space:nowrap}
.search-tg kbd{font:500 var(--fs-micro)/1 var(--mono);padding:4px 7px;border-radius:999px;background:rgb(var(--ink-rgb) / .06);color:var(--mute);white-space:nowrap}
html:not([data-theme]) .search-tg{display:none}
@media (max-width:1240px){.search-tg{min-width:0}.search-tg .lbl{display:none}}
@media (max-width:640px),(hover:none) and (pointer:coarse){
  .search-tg{width:34px;height:34px;min-width:0;padding:0;justify-content:center;border-color:transparent;background:none;color:var(--ink);opacity:.82}
  .search-tg:hover,.search-tg:focus-visible{opacity:1;border-color:transparent;background:rgb(var(--ink-rgb) / .06)}
  .search-tg svg{width:17px;height:17px}
  .search-tg .lbl,.search-tg kbd{display:none}
}
html.cmdk-on{overflow:hidden}
.cmdk{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:12vh 16px 16px;border:0;background:transparent;color:var(--body);overflow:hidden}
.cmdk[open]{display:flex;justify-content:center;align-items:flex-start}
.cmdk::backdrop{background:rgb(var(--shade-rgb) / .4)}
.cmdk-panel{display:flex;flex-direction:column;width:min(680px,100%);max-height:min(640px,78vh);overflow:hidden;
  background:var(--cream);border:1px solid var(--rule-strong);border-radius:14px;
  box-shadow:0 1px 0 rgb(var(--ink-rgb) / .04),0 24px 64px -12px rgb(var(--shade-rgb) / .34),0 8px 20px -8px rgb(var(--shade-rgb) / .18);
  font:400 var(--fs-ui)/1.45 var(--sans);animation:cmdk-in 180ms var(--ease)}
@keyframes cmdk-in{from{opacity:0;transform:translateY(-6px) scale(.985)}}
.cmdk-head{display:flex;align-items:center;gap:10px;padding:0 12px 0 18px;border-bottom:1px solid var(--rule)}
.cmdk-head>svg{width:17px;height:17px;flex:none;color:var(--mute)}
.cmdk-in{flex:1;min-width:0;height:56px;border:0;outline:0;background:none;color:var(--ink);font:400 var(--fs-prose)/1 var(--sans);letter-spacing:-.005em}
.cmdk .cmdk-in:focus,.cmdk .cmdk-in:focus-visible{outline:0;box-shadow:none}
.cmdk-head,.cmdk-pills,.cmdk-foot{flex:none}
.cmdk-in::placeholder{color:var(--faint)}
.cmdk-in::-webkit-search-cancel-button{display:none}
.cmdk-x{flex:none;font:500 var(--fs-micro)/1 var(--mono);padding:5px 8px;border-radius:6px;border:1px solid var(--rule);color:var(--mute);cursor:pointer}
.cmdk-x:hover{color:var(--ink);border-color:var(--rule-strong)}
.cmdk-x .t{display:none}
.cmdk-pills{display:flex;gap:6px;padding:10px 14px;border-bottom:1px solid var(--rule);overflow-x:auto;scrollbar-width:none}
.cmdk-pills::-webkit-scrollbar{display:none}
.cmdk-pill{flex:none;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;border:1px solid var(--rule);
  font:500 var(--fs-meta)/1.1 var(--sans);color:var(--mute);cursor:pointer;transition:color var(--t-state) var(--ease),border-color var(--t-state) var(--ease),background-color var(--t-state) var(--ease)}
.cmdk-pill:hover{color:var(--ink);border-color:var(--rule-strong)}
.cmdk-pill[aria-checked="true"]{color:var(--cream);background:var(--ink);border-color:var(--ink)}
.cmdk-pill .n{font:500 var(--fs-micro)/1 var(--mono);opacity:.7}
.cmdk-pill .n:empty{display:none}
.cmdk-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:6px 8px 10px;scrollbar-width:thin;scrollbar-color:var(--rule) transparent}
.cmdk-label{margin:10px 10px 6px;font:600 var(--fs-micro)/1.2 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.cmdk-list{display:flex;flex-direction:column;gap:1px}
.cmdk-opt{position:relative;display:grid;grid-template-columns:64px minmax(0,1fr) 18px;align-items:start;gap:0 10px;padding:9px 10px 9px 12px;border-radius:9px;
  text-decoration:none;color:inherit;cursor:pointer;scroll-margin:8px;content-visibility:auto;contain-intrinsic-size:auto 66px}
.cmdk-opt[aria-selected="true"]{background:var(--paper)}
.cmdk-opt[aria-selected="true"]::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:2px;border-radius:2px;background:var(--red)}
.cmdk-k{margin-top:3px;font:600 var(--fs-micro)/1.3 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cmdk-k.rule{color:var(--red)}
.cmdk-k.std{color:var(--umber)}
.cmdk-k.act{color:var(--moss)}
.cmdk-m{min-width:0;display:flex;flex-direction:column;gap:2px}
.cmdk-t{font:600 var(--fs-ui)/1.35 var(--sans);color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmdk-t.code{font:600 var(--fs-small)/1.4 var(--mono)}
.cmdk-d{font-size:var(--fs-small);line-height:1.45;color:var(--body);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.cmdk-d.code{font:400 var(--fs-meta)/1.5 var(--mono);color:var(--mute)}
.cmdk-c{font:400 var(--fs-meta)/1.3 var(--mono);color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmdk-g{margin-top:2px;font:500 var(--fs-small)/1.3 var(--mono);color:var(--mute);opacity:0;text-align:right}
.cmdk-opt[aria-selected="true"] .cmdk-g{opacity:1}
.cmdk mark{background:rgb(var(--red-rgb) / .14);color:var(--ink);border-radius:3px;padding:0 1px;box-shadow:0 1.5px 0 rgb(var(--red-rgb) / .55)}
.cmdk-none{margin:30px 16px 34px;text-align:center;color:var(--mute);font-size:var(--fs-ui)}
.cmdk-none b{color:var(--ink);font-weight:600}
.cmdk-foot{display:flex;align-items:center;gap:16px;padding:9px 16px;border-top:1px solid var(--rule);background:rgb(var(--ink-rgb) / .022);font-size:var(--fs-meta);color:var(--mute)}
.cmdk-foot span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.cmdk-foot kbd{display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;padding:0 5px;border-radius:5px;border:1px solid var(--rule);border-bottom-width:2px;font:500 var(--fs-micro)/1 var(--mono);color:var(--body);background:var(--cream)}
.cmdk-foot .st{margin-left:auto;font:400 var(--fs-micro)/1 var(--mono)}
.cmdk-toast{position:fixed;left:50%;bottom:calc(28px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:inline-flex;align-items:center;gap:8px;
  padding:10px 16px 10px 13px;border-radius:999px;background:var(--ink);color:var(--cream);font:500 var(--fs-small)/1.2 var(--sans);
  box-shadow:0 10px 30px -8px rgb(var(--shade-rgb) / .4);opacity:0;transform:translate(-50%,10px);pointer-events:none;
  transition:opacity 200ms var(--ease),transform 260ms var(--ease)}
.cmdk-toast.on{opacity:1;transform:translate(-50%,0)}
.cmdk-toast svg{width:15px;height:15px;flex:none;color:var(--cream)}
@media (max-width:640px){
  .cmdk{padding:0}
  .cmdk[open]{align-items:stretch}
  .cmdk-panel{width:100%;max-height:none;height:100%;border:0;border-radius:0;box-shadow:none;animation:cmdk-up 220ms var(--ease)}
  @keyframes cmdk-up{from{opacity:.4;transform:translateY(24px)}}
  .cmdk-head{padding:env(safe-area-inset-top,0px) 8px 0 16px}
  .cmdk-in{font-size:var(--fs-body);height:58px}
  .cmdk-x{border:0;padding:12px 8px;font:500 var(--fs-ui)/1 var(--sans);color:var(--ink)}
  .cmdk-x .k{display:none}
  .cmdk-x .t{display:inline}
  .cmdk-pills{padding:8px 12px}
  .cmdk-body{padding:4px 6px calc(16px + env(safe-area-inset-bottom,0px))}
  .cmdk-opt{grid-template-columns:52px minmax(0,1fr);padding:11px 10px}
  .cmdk-g,.cmdk-foot{display:none}
}
@media (prefers-reduced-motion:reduce){.search-tg,.cmdk-pill,.cmdk-toast{transition:none}.cmdk-panel{animation:none}}
"""

# The script: no globals, built lazily, the index fetched on the first open (or a hover of a
# trigger). The ranking is plain arithmetic over pre-lowered strings; see score().
SEARCH_JS = r"""
(() => {
  const INDEX_URL = '/search-index.json?v=unversioned';
  const tgs = [...document.querySelectorAll('.search-tg')];
  const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
  const mac = /Mac|iPhone|iPad|iPod/i.test(plat);
  tgs.forEach(b => {
    const k = b.querySelector('kbd'); if (k) k.textContent = mac ? '⌘K' : 'Ctrl K';
    b.setAttribute('aria-keyshortcuts', mac ? 'Meta+K /' : 'Control+K /');
    b.title = 'Search the site (' + (mac ? '⌘K' : 'Ctrl+K') + ')';
    b.addEventListener('click', () => open());
    b.addEventListener('pointerenter', () => load(), { once: true });
    b.addEventListener('focus', () => load(), { once: true });
  });
  const INSTALL = 'curl -fsSL https://hirsel.ai/install.sh | sh';
  const A = (t, x, u, extra) => Object.assign({ t, x, u: u || '', k: 'act' }, extra || {});
  const ACTS = [
    A('Primer', 'The whole language in one page: syntax, ownership, capabilities, budgets, the CLI loop', '/docs/#language'),
    A('Cookbook', 'Tested, task-shaped recipes', '/docs/#cookbook'),
    A('Spec reference', 'The normative chapters and every rule ID', '/docs/spec/'),
    A('Standard library', 'Every std module and its operations', '/docs/std/'),
    A('pkg.hirsel.ai', 'The package registry: signed, capability-audited libraries', 'https://pkg.hirsel.ai'),
    A('Copy install command', INSTALL, '', { copy: INSTALL, done: 'Install command copied' }),
    A('llms.txt', 'The docs index for coding agents', '/llms.txt'),
    A('llms-full.txt', 'Intro, primer, cookbook, std index and agent skill in one file', '/llms-full.txt'),
    A('primer.md', 'The Primer as Markdown', '/primer.md'),
    A('cookbook.md', 'The Cookbook as Markdown', '/cookbook.md'),
    A('api-index.md', 'The standard library index as Markdown', '/api-index.md'),
    A('Gallery', 'Systems built in Hirsel', '/gallery/'),
    A('Blog', 'Notes on the language, compiler, runtime and the systems built with it', '/blog/'),
    A('Releases', 'Toolchain channels, signing keys and every tagged release', '/releases/'),
    A('Switch light or dark theme', 'Toggle the colour theme', '', { run: () => { const b = document.querySelector('.theme-tg'); if (b) b.click(); } }),
    A('Hirsel on GitHub', 'github.com/hirsel-lang/hirsel', 'https://github.com/hirsel-lang/hirsel'),
  ];
  const QUICK = ACTS.slice(0, 7);
  const CATS = [['all', 'All'], ['docs', 'Docs & Spec'], ['std', 'Stdlib'], ['blog', 'Blog'], ['gallery', 'Gallery'], ['act', 'Actions']];
  const CAT_OF = { home: 'docs', docs: 'docs', spec: 'docs', rule: 'docs', std: 'std', blog: 'blog', gallery: 'gallery', act: 'act' };
  const TAG = { home: 'Home', docs: 'Docs', spec: 'Spec', rule: 'Rule', std: 'Std', blog: 'Blog', gallery: 'Gallery', act: 'Action' };
  const RULE = /^([A-Z][A-Z0-9]*-\d+[a-z]?)[:.]\s/;
  const SEP = ' › ';
  const sq = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  // the site sets robot\u2019s and \u201cquoted\u201d; a typed robot's or "quoted" still matches them
  const low = s => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // "HTTP/2", "std.json" and "OWN-8" also read as "http2", "stdjson" and "own8"
  const loose = s => s.replace(/([a-z0-9])[\/.\-]+(?=[a-z0-9])/g, '$1');
  const prep = o => {
    o.tl = low(o.t); o.tq = loose(o.tl); o.ts = sq(o.t); o.xl = low(o.x || ''); o.cl = low(o.c || '');
    o.wl = low(o.w || ''); o.ul = (o.u || '').toLowerCase(); o.r = o.r || ''; return o;
  };
  ACTS.forEach(prep);

  let items = null, loading = null, failed = false;
  function load() {
    if (!loading) loading = fetch(INDEX_URL).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { items = expand(d); failed = false; if (dlg && dlg.open) render(); search('e'); })  // one warm-up pass, so the first keystroke ranks as fast as the rest
      .catch(() => { loading = null; failed = true; if (dlg && dlg.open) render(); });
    return loading;
  }
  function expand(d) {
    const out = [], P = d.pages.map(([u, t, c, k, x, trail]) => { const it = prep({ u, t, c, k, x, top: 1 }); it.trail = trail; out.push(it); return it; });
    const S = [];
    d.secs.forEach(([p, a, t, par, x, w]) => {
      const pg = P[p], m = RULE.exec(t + ' '), parent = par >= 0 ? S[par] : null;
      const it = prep({ u: pg.u + '#' + a, t, x, w, k: m ? 'rule' : pg.k, r: m ? sq(m[1]) : '',
        c: pg.trail + (parent ? SEP + parent.t : '') });
      S.push(it); out.push(it);
    });
    d.std.forEach(([mod, a, flat]) => {
      const u = '/docs/std/#' + a, names = flat.filter((_, i) => !(i & 1));
      out.push(prep({ u, t: mod, k: 'std', top: 1, c: 'Stdlib', w: names.join(' '),
        x: names.length + (names.length === 1 ? ' operation: ' : ' operations: ') + names.slice(0, 12).join(', ') + (names.length > 12 ? ', …' : '') }));
      for (let i = 0; i < flat.length; i += 2)
        out.push(prep({ u, t: mod + '.' + flat[i], sym: flat[i], k: 'std', code: 1, c: 'Stdlib' + SEP + mod, x: flat[i] + flat[i + 1] }));
    });
    return out;
  }

  // a term's strength in one string: 0 none, 1 inside a word, 2 at a word's start, 3 a whole word
  const an = c => (c >= 48 && c <= 57) || (c >= 97 && c <= 122);
  function hit(s, t) {
    let i = s.indexOf(t);
    if (i < 0) return 0;
    const t0 = an(t.charCodeAt(0)), te = an(t.charCodeAt(t.length - 1));
    let best = 0;
    for (let n = 0; i >= 0 && n < 12; n++) {
      const st = i === 0 || !t0 || !an(s.charCodeAt(i - 1)), j = i + t.length;
      const en = j >= s.length || !te || !an(s.charCodeAt(j));
      const h = st ? (en ? 3 : 2) : 1;
      if (h > best && (best = h) === 3) break;
      i = s.indexOf(t, i + 1);
    }
    return best;
  }
  const TW = [0, 14, 30, 40], WW = [0, 6, 16, 20], XW = [0, 3, 6, 8];
  // A rule ID typed with its separator ("OWN-8", "own 8") is that rule; "http2" is a word, not HTTP-2.
  function score(it, terms, q, qq, qs, rule) {
    let s = 0, titled = true;
    if (rule && it.r) { if (it.r === qs) s += 1000; else if (it.r.startsWith(qs)) s += 120; }
    for (const { t, ts } of terms) {
      let h = hit(it.tl, t);
      if (h < 3 && it.tq !== it.tl) { const h2 = hit(it.tq, t); if (h2 > h) h = h2; }
      let b = TW[h];
      if (it.sym === t && b < 60) b = 60;
      if (b < 14 && ts.length > 1 && it.ts.includes(ts)) b = 12;
      if (!b) titled = false;
      if (b < 20 && it.wl) { const w = WW[hit(it.wl, t)]; if (w > b) b = w; }
      if (b < 8) {
        const x = XW[hit(it.xl, t)];
        b = x > b ? x : b;
        if (b < 7 && it.cl.includes(t)) b = 7;
        if (b < 5 && it.ul.includes(t)) b = 5;
      }
      if (!b) return 0;
      s += b;
    }
    if (it.tl === q || it.tq === qq) s += 50; else if (it.tl.startsWith(q) || it.tq.startsWith(qq)) s += 20;
    if (it.k === 'act' && titled) s += 60;
    if (it.top) s += 6;
    return s - it.t.length * .02;
  }
  function search(q) {
    const ql = low(q).trim(), words = ql.split(/\s+/).map(t => t.replace(/^std\./, '')).filter(Boolean);
    const terms = words.map(t => ({ t, ts: sq(t) })), qs = sq(ql), qq = loose(ql);
    const rule = /^[a-z][a-z0-9]*[\s_-]+\d/.test(ql);
    const pool = items ? ACTS.concat(items) : ACTS, res = [], n = { all: 0, docs: 0, std: 0, blog: 0, gallery: 0, act: 0 };
    for (const it of pool) {
      const s = score(it, terms, ql, qq, qs, rule);
      if (s > 0) { res.push([s, it]); n.all++; n[CAT_OF[it.k]]++; }
    }
    res.sort((a, b) => b[0] - a[0]);
    return { res: res.map(r => r[1]), n, terms: words };
  }

  // a term as a pattern that also matches across the separators loose() drops ("http2" marks "HTTP/2")
  const pattern = t => new RegExp([...t].map(c => c === "'" ? "['\u2018\u2019]" : c === '"' ? '["\u201c\u201d]' : c.replace(/[\\^$.*+?()[\]{}|\/-]/g, '\\$&')).join('[\\/.\\-]?'), 'g');
  // highlight the patterns in s (escaped); with clip, a window that starts near the first one
  function mark(s, rx, clip) {
    const l = s.toLowerCase(), R = [];
    for (const re of rx) for (const m of l.matchAll(re)) if (m[0]) R.push([m.index, m.index + m[0].length]);
    R.sort((a, b) => a[0] - b[0]);
    let from = 0;
    if (clip && R.length && R[0][0] > clip) { from = s.lastIndexOf(' ', R[0][0] - 24) + 1; }
    let out = from ? '…' : '', at = from;
    for (const [a, b] of R) {
      if (b <= at) continue;
      const a2 = Math.max(a, at);
      out += esc(s.slice(at, a2)) + '<mark>' + esc(s.slice(a2, b)) + '</mark>'; at = b;
    }
    return out + esc(s.slice(at));
  }

  let dlg, input, list, body, pills, label, stat, scrolled = false, last = null, cat = 'all', shown = [], active = 0, timer = 0, restore = true;
  function dom() {
    if (dlg) return;
    dlg = document.createElement('dialog');
    dlg.className = 'cmdk'; dlg.setAttribute('aria-label', 'Search hirsel.ai');
    dlg.innerHTML =
      '<div class="cmdk-panel">'
      + '<div class="cmdk-head">' + SEARCH_ICON
      + '<input class="cmdk-in" type="search" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" aria-label="Search docs, spec, std, blog and gallery" placeholder="Search docs, spec rules, std…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">'
      + '<button class="cmdk-x" type="button" aria-label="Close search"><span class="k">Esc</span><span class="t">Cancel</span></button></div>'
      + '<div class="cmdk-pills" role="radiogroup" aria-label="Filter results">'
      + CATS.map(([k, v]) => '<button class="cmdk-pill" type="button" role="radio" tabindex="-1" data-c="' + k + '" aria-checked="false">' + esc(v) + '<span class="n"></span></button>').join('')
      + '</div><div class="cmdk-body"><p class="cmdk-label" id="cmdk-label" aria-live="polite"></p>'
      + '<div class="cmdk-list" id="cmdk-list" role="listbox" aria-labelledby="cmdk-label"></div></div>'
      + '<div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>Tab</kbd> filter</span><span><kbd>Esc</kbd> close</span><span class="st"></span></div>'
      + '</div>';
    document.body.append(dlg);
    input = dlg.querySelector('.cmdk-in'); list = dlg.querySelector('.cmdk-list'); body = dlg.querySelector('.cmdk-body');
    pills = [...dlg.querySelectorAll('.cmdk-pill')]; label = dlg.querySelector('.cmdk-label'); stat = dlg.querySelector('.st');
    input.addEventListener('input', () => { active = 0; render(); });
    body.addEventListener('scroll', () => { scrolled = body.scrollTop > 0; }, { passive: true });
    dlg.querySelector('.cmdk-x').addEventListener('click', () => close());
    pills.forEach(p => p.addEventListener('click', () => { setCat(p.dataset.c); input.focus(); }));
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('close', () => {
      document.documentElement.classList.remove('cmdk-on');
      if (restore && last && last.isConnected) last.focus({ preventScroll: true });
      restore = true;
    });
    // the palette's keys never reach the page's own handlers (the homepage walks on arrows)
    dlg.addEventListener('keydown', e => { e.stopPropagation(); key(e); });
    list.addEventListener('pointermove', e => {
      const o = e.target.closest('.cmdk-opt'); if (o && +o.dataset.i !== active) { active = +o.dataset.i; paint(false); }
    });
    list.addEventListener('click', e => {
      const o = e.target.closest('.cmdk-opt'); if (!o) return;
      if (o.href && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return;
      e.preventDefault(); go(shown[+o.dataset.i]);
    });
  }
  const SEARCH_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4 14 14"/></svg>';
  const OK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.4 6.5 11.7 12.8 4.8"/></svg>';

  function setCat(c) { cat = c; active = 0; render(); }
  function key(e) {
    if (e.isComposing) return;
    const k = e.key, n = shown.length;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault(); if (n) { active = (active + (k === 'ArrowDown' ? 1 : -1) + n) % n; paint(true); }
    } else if (k === 'Home' && e.ctrlKey || k === 'PageUp') { e.preventDefault(); active = 0; paint(true); }
    else if (k === 'End' && e.ctrlKey || k === 'PageDown') { e.preventDefault(); active = Math.max(0, n - 1); paint(true); }
    else if (k === 'Enter') { e.preventDefault(); if (shown[active]) go(shown[active], e.metaKey || e.ctrlKey); }
    // a search field's own Esc would only clear it; here Esc always closes
    else if (k === 'Escape') { e.preventDefault(); close(); }
    else if (k === 'Tab' || ((k === 'ArrowRight' || k === 'ArrowLeft') && e.target === input && caretAtEdge(k))) {
      e.preventDefault();
      const i = CATS.findIndex(c => c[0] === cat), d = (k === 'Tab' ? !e.shiftKey : k === 'ArrowRight') ? 1 : -1;
      setCat(CATS[(i + d + CATS.length) % CATS.length][0]);
      input.focus();
    } else if ((k === 'k' || k === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); close(); }
  }
  function caretAtEdge(k) {
    const v = input.value, a = input.selectionStart, b = input.selectionEnd;
    if (a !== b) return false;
    return k === 'ArrowRight' ? b === v.length : a === 0;
  }

  function opt(it, i, terms) {
    const tag = TAG[it.k] || '', tm = terms ? mark(it.t, terms) : esc(it.t);
    const x = it.x ? (terms ? mark(it.x, terms, 90) : esc(it.x)) : '';
    const attrs = ' class="cmdk-opt" role="option" id="cmdk-o-' + i + '" data-i="' + i + '" aria-selected="' + (i === active) + '"';
    const inner = '<span class="cmdk-k ' + it.k + '">' + tag + '</span><span class="cmdk-m">'
      + '<span class="cmdk-t' + (it.code ? ' code' : '') + '">' + tm + '</span>'
      + (x ? '<span class="cmdk-d' + (it.code ? ' code' : '') + '">' + x + '</span>' : '')
      + (it.c ? '<span class="cmdk-c">' + esc(it.c) + '</span>' : '')
      + '</span><span class="cmdk-g" aria-hidden="true">' + (it.copy ? '⎘' : '↵') + '</span>';
    return it.u ? '<a' + attrs + ' href="' + esc(it.u) + '" tabindex="-1">' + inner + '</a>' : '<div' + attrs + '>' + inner + '</div>';
  }
  const MAX = 60;
  function render() {
    const q = input.value.trim(), t0 = performance.now();
    let head = '', terms = null, n = null;
    if (!q) {
      if (cat === 'all') { shown = QUICK; head = 'Quick jumps'; }
      else if (cat === 'act') { shown = ACTS; head = 'Actions'; }
      else if (items) { shown = items.filter(it => it.top && CAT_OF[it.k] === cat); head = 'Browse ' + CATS.find(c => c[0] === cat)[1]; }
      else { shown = []; head = failed ? 'The search index did not load' : 'Loading the index…'; }
    } else {
      const r = search(q);
      dlg.dataset.sms = (performance.now() - t0).toFixed(2);  // the ranking alone, read by the browser checks
      terms = r.terms.map(pattern); n = r.n;
      shown = (cat === 'all' ? r.res : r.res.filter(it => CAT_OF[it.k] === cat)).slice(0, MAX);
      const total = cat === 'all' ? n.all : n[cat];
      head = !items && !failed ? 'Searching actions; the index is loading…' : total ? (total > MAX ? 'Top ' + MAX + ' of ' + total : total + (total === 1 ? ' result' : ' results')) : '';
    }
    pills.forEach(p => {
      p.setAttribute('aria-checked', p.dataset.c === cat ? 'true' : 'false');
      p.querySelector('.n').textContent = n ? n[p.dataset.c] : '';
    });
    if (active >= shown.length) active = 0;
    label.textContent = head; label.hidden = !head;
    list.innerHTML = shown.map((it, i) => opt(it, i, terms)).join('')
      || (q ? '<p class="cmdk-none">No results for <b>' + esc(q) + '</b>' + (cat !== 'all' ? ' in ' + esc(CATS.find(c => c[0] === cat)[1]) : '') + '. Try a rule ID like <b>OWN-8</b> or a module like <b>wsock</b>.</p>' : '');
    stat.textContent = items ? items.length.toLocaleString('en') + ' entries' : '';
    paint(false);
    dlg.dataset.ms = (performance.now() - t0).toFixed(2);  // the ranking and the new rows, read by the browser checks
    if (scrolled) { body.scrollTop = 0; scrolled = false; }  // only when needed: setting it forces a layout
  }
  function paint(scroll) {
    let cur = null;
    list.querySelectorAll('.cmdk-opt').forEach(o => {
      const on = +o.dataset.i === active; o.setAttribute('aria-selected', on ? 'true' : 'false'); if (on) cur = o;
    });
    if (cur) { input.setAttribute('aria-activedescendant', cur.id); if (scroll) cur.scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }

  function copy(text, done) {
    const fallback = () => {
      const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', '');
      t.style.cssText = 'position:fixed;opacity:0;pointer-events:none'; document.body.append(t); t.select();
      try { if (document.execCommand('copy')) done(); } finally { t.remove(); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }
  let toastEl = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div'); toastEl.className = 'cmdk-toast'; toastEl.setAttribute('role', 'status');
      document.body.append(toastEl);
    }
    toastEl.innerHTML = OK_ICON + '<span></span>'; toastEl.lastChild.textContent = msg;
    requestAnimationFrame(() => toastEl.classList.add('on'));
    clearTimeout(timer); timer = setTimeout(() => toastEl.classList.remove('on'), 1900);
  }
  function go(it, newTab) {
    if (!it) return;
    if (it.copy) { close(); copy(it.copy, () => toast(it.done || 'Copied')); return; }
    if (it.run) { close(); it.run(); return; }
    const url = new URL(it.u, location.href);
    if (newTab) { window.open(url.href, '_blank', 'noopener'); return; }
    restore = false; close();
    if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search && url.hash) {
      if (url.hash === location.hash) { const el = document.getElementById(decodeURIComponent(url.hash.slice(1))); if (el) el.scrollIntoView(); }
      else location.hash = url.hash;
      const el = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (el) { if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }
    } else location.href = url.href;
  }
  function open() {
    dom();
    if (dlg.open) return;
    last = document.activeElement;
    cat = 'all'; active = 0; input.value = '';
    document.documentElement.classList.add('cmdk-on');
    dlg.showModal();
    render(); input.focus();
    load();
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  const typing = t => !!t && (t.isContentEditable || !!(t.closest && t.closest('input,textarea,select')));
  addEventListener('keydown', e => {
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      if (dlg && dlg.open) return;
      e.preventDefault(); e.stopPropagation(); open();
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !(dlg && dlg.open)) {
      e.preventDefault(); e.stopPropagation(); open();
    }
  }, true);
})();
"""

# ---------------------------------------------------------------- the homepage's regions

REGIONS = {
    "css": ("/* SEARCH css: generated by tools/site_search.py; do not edit */\n", "/* end SEARCH css */\n"),
    "button": ("<!-- SEARCH-TRIGGER: generated by tools/site_search.py; do not edit -->\n", "<!-- end SEARCH-TRIGGER -->\n"),
    "js": ("<!-- SEARCH js: generated by tools/site_search.py; do not edit -->\n", "<!-- end SEARCH js -->\n"),
}


def render(page: str) -> str:
    bodies = {
        "css": SEARCH_CSS.lstrip("\n"),
        "button": f"  {SEARCH_TRIGGER_HTML}\n",
        "js": f"<script>{SEARCH_JS}</script>\n",
    }
    for name, (begin, end) in REGIONS.items():
        if page.count(begin) != 1 or page.count(end) != 1:
            sys.exit(f"site_search: site/index.html needs one {begin.strip()} marker pair")
        a, b = page.index(begin) + len(begin), page.index(end)
        page = page[:a] + bodies[name] + page[b:]
    return page


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="fail if the homepage's regions are stale")
    ap.add_argument("--out-dir", type=Path, metavar="DIR", help="write DIR/search-index.json from the pages in DIR")
    ap.add_argument("--release-tag", metavar="TAG")
    args = ap.parse_args()
    if args.out_dir:
        from site_paths import hirsel_repo

        write_index(args.out_dir, args.release_tag or "main", hirsel_repo())
        return
    page = HTML.read_text(encoding="utf-8")
    new = render(page)
    if args.check:
        if new != page:
            sys.exit("site_search: site/index.html is stale; run tools/site_search.py")
        return
    if new != page:
        HTML.write_text(new, encoding="utf-8")


if __name__ == "__main__":
    main()
