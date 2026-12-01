#!/usr/bin/env python3
"""Generate /gallery/ and /blog/ from content/.

content/gallery/<slug>.md is one gallery entry (TOML front matter between `+++` lines, no body);
content/blog/<slug>.md is one post (front matter, then Markdown). Images live under
content/<collection>/img/<slug>/ and diagrams in content/diagrams/<name>.svg. One generator reads both
collections, so the cross-links between them resolve in one place. A diagram too wide to read on a
phone may have a portrait variant, content/diagrams/<name>.narrow.svg, which plates show at 640px and
below in place of the wide one.

  site_content.py --check
      Run the content laws and exit non-zero on any breach. Needs no Hirsel checkout.
  site_content.py --out-dir DIR [--release-tag TAG]
      Write gallery/index.html, blog/index.html, blog/<slug>/index.html, blog/<slug>.md,
      blog/feed.xml, the images and diagrams/<name>.svg into DIR. Code is highlighted with the
      Tree-sitter grammar of the Hirsel checkout (HIRSEL_REPO).
  site_content.py prepare-image SRC --dir gallery|blog --slug S --name N [--quality Q]
      Author-time conversion of a capture to content/<dir>/img/<S>/<N>.webp with cwebp. The build
      never runs it.
"""

from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import math
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
ORIGIN = "https://hirsel.ai"

GROUPS = {
    "live": ("01", "Live demos"),
    "platform": ("02", "Core platform"),
    "network": ("03", "Networking & protocols"),
    "compute": ("04", "Compute, media & data"),
}
STATUSES = ("live", "local", "library")
VISUAL_KINDS = ("screenshot", "diagram", "code", "none")
SLUG_RE = re.compile(r"^[a-z0-9-]+$")
DENY_RE = re.compile(r"\b(fastest|blazing(ly)?|best|revolutionary)\b", re.IGNORECASE)
# Brownout's repository is private and its Fly origin is not a canonical domain.
BANNED_LINK_RE = re.compile(r"fly\.dev|github\.com/samgalanakis", re.IGNORECASE)
MAX_IMAGE_BYTES = 450 * 1000
MAX_POSTS = 30
WORDS_PER_MINUTE = 230
MAX_CODE_LINES = 10
VERMILION = "#CB271F"

FENCE_LINE_RE = re.compile(r"^\s*(```|~~~)")
FIGURE_LINE_RE = re.compile(r'^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)\s*(\{wide\})?\s*$')
DIAGRAM_LINE_RE = re.compile(r'^@diagram\(([a-z0-9-]+)(?:\s+"([^"]*)")?\)\s*$')
SIDENOTE_DEF_LINE_RE = re.compile(r"^\[\^([A-Za-z0-9-]+)\]:\s*(.*)$")
SIDENOTE_REF_ANY_RE = re.compile(r"\[\^([A-Za-z0-9-]+)\](?!:)")
MD_LINK_RE = re.compile(r"\]\(([^)\s]+)")


class ContentError(Exception):
    pass


@dataclass
class Entry:
    slug: str
    meta: dict
    path: Path


@dataclass
class Post:
    slug: str
    meta: dict
    body: str
    path: Path
    published: dt.date = dt.date.min
    updated: dt.date = dt.date.min
    words: int = 0

    @property
    def minutes(self) -> int:
        return max(1, math.ceil(self.words / WORDS_PER_MINUTE))


@dataclass
class Content:
    entries: list[Entry] = field(default_factory=list)
    posts: list[Post] = field(default_factory=list)


# ---------------------------------------------------------------------------------------------
# Loading and the laws


def split_front_matter(text: str, path: Path) -> tuple[dict, str]:
    if not text.startswith("+++\n"):
        raise ContentError(f"{path}: must start with a `+++` front matter line")
    end = text.find("\n+++\n", 4)
    if end < 0:
        raise ContentError(f"{path}: front matter has no closing `+++` line")
    try:
        meta = tomllib.loads(text[4:end])
    except tomllib.TOMLDecodeError as error:
        raise ContentError(f"{path}: front matter: {error}") from error
    return meta, text[end + 5 :]


def strip_fences(body: str) -> list[str]:
    """Body lines outside fenced code blocks."""
    out: list[str] = []
    fenced = False
    for line in body.splitlines():
        if FENCE_LINE_RE.match(line):
            fenced = not fenced
            continue
        if not fenced:
            out.append(line)
    return out


def image_size(path: Path) -> tuple[int, int]:
    """(width, height) from a WebP (VP8, VP8L, VP8X) or PNG header."""
    data = path.read_bytes()[:64]
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X":
            w = int.from_bytes(data[24:27], "little") + 1
            h = int.from_bytes(data[27:30], "little") + 1
            return w, h
        if chunk == b"VP8 ":
            w, h = struct.unpack("<HH", data[26:30])
            return w & 0x3FFF, h & 0x3FFF
        if chunk == b"VP8L":
            bits = int.from_bytes(data[21:25], "little")
            return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    raise ContentError(f"{path}: not a WebP or PNG image")


def resolve_image(collection: str, src: str) -> Path:
    path = (CONTENT / collection / src).resolve()
    if CONTENT.resolve() not in path.parents:
        raise ContentError(f"{collection}: image {src!r} is outside content/")
    return path


def image_url(path: Path) -> str:
    return "/" + path.relative_to(CONTENT.resolve()).as_posix()


def retina_variant(path: Path) -> Path | None:
    hi = path.with_name(f"{path.stem}@2x{path.suffix}")
    return hi if hi.is_file() else None


def diagram_path(name: str) -> Path:
    return CONTENT / "diagrams" / f"{name}.svg"


def narrow_diagram_path(name: str) -> Path:
    return CONTENT / "diagrams" / f"{name}.narrow.svg"


def diagram_title(svg: str) -> str:
    m = re.search(r"<title>([^<]+)</title>", svg)
    return html.unescape(m.group(1).strip()) if m else ""


def load() -> tuple[Content, list[str]]:
    """Read content/ and apply every law; returns the content and the list of breaches."""
    errors: list[str] = []
    content = Content()
    images: set[Path] = set()
    diagrams: set[str] = set()

    def need(meta: dict, where: str, keys: tuple[str, ...]) -> None:
        for key in keys:
            value = meta.get(key)
            if value is None or (isinstance(value, str) and not value.strip()):
                errors.append(f"{where}: missing `{key}`")

    def deny(where: str, *texts: object) -> None:
        for text in texts:
            if isinstance(text, str) and (m := DENY_RE.search(text)):
                errors.append(f"{where}: {m.group(0)!r} is on the deny-list; state the measured fact instead")

    def check_image(collection: str, where: str, spec: dict, *, screenshot: bool) -> None:
        need(spec, where, ("src", "alt", "caption"))
        if screenshot:
            need(spec, where, ("source",))
        for key in ("src", "src_dark"):
            if key == "src" or key in spec:
                check_image_file(collection, where, spec.get(key))

    def check_image_file(collection: str, where: str, src: object) -> None:
        if not isinstance(src, str):
            errors.append(f"{where}: an image path must be a string")
            return
        try:
            path = resolve_image(collection, src)
        except ContentError as error:
            errors.append(f"{where}: {error}")
            return
        files = [path] + ([hi] if (hi := retina_variant(path)) else [])
        for f in files:
            if not f.is_file():
                errors.append(f"{where}: image {src!r} does not exist")
                continue
            images.add(f)
            if f.suffix not in (".webp", ".png"):
                errors.append(f"{where}: {f.name}: images are WebP (or PNG)")
            if (size := f.stat().st_size) > MAX_IMAGE_BYTES:
                errors.append(f"{where}: {f.name} is {size} bytes; the limit is {MAX_IMAGE_BYTES}")
            try:
                image_size(f)
            except ContentError as error:
                errors.append(str(error))

    def check_diagram(where: str, name: object) -> None:
        if not isinstance(name, str) or not diagram_path(name).is_file():
            errors.append(f"{where}: diagram {name!r} does not exist in content/diagrams/")
            return
        diagrams.add(name)

    def check_proof(where: str, proof: object) -> None:
        if proof is None:
            return
        if not isinstance(proof, list) or not 1 <= len(proof) <= 5:
            errors.append(f"{where}: [[proof]] holds 1 to 5 facts")
            return
        for i, fact in enumerate(proof, 1):
            need(fact, f"{where} proof {i}", ("value", "label", "source"))
            deny(f"{where} proof {i}", fact.get("value"), fact.get("label"))

    def check_links(where: str, links: object) -> None:
        if links is None:
            return
        if not isinstance(links, list):
            errors.append(f"{where}: [[links]] must be an array of tables")
            return
        for i, link in enumerate(links, 1):
            need(link, f"{where} link {i}", ("label", "href"))

    def check_visual(collection: str, where: str, visual: dict) -> None:
        kind = visual.get("kind", "none")
        if kind not in VISUAL_KINDS:
            errors.append(f"{where}: visual.kind {kind!r} is not one of {', '.join(VISUAL_KINDS)}")
        elif kind == "screenshot":
            check_image(collection, where, visual, screenshot=True)
        elif kind == "diagram":
            need(visual, where, ("name", "caption"))
            check_diagram(where, visual.get("name"))
        elif kind == "code":
            need(visual, where, ("code",))
            code = visual.get("code", "")
            if isinstance(code, str) and len(code.strip("\n").splitlines()) > MAX_CODE_LINES:
                errors.append(f"{where}: a code preview has at most {MAX_CODE_LINES} lines")

    def collection_files(name: str) -> list[Path]:
        folder = CONTENT / name
        return sorted(folder.glob("*.md")) if folder.is_dir() else []

    for path in collection_files("gallery"):
        where = f"content/gallery/{path.name}"
        slug = path.stem
        if not SLUG_RE.match(slug):
            errors.append(f"{where}: slug {slug!r} must match [a-z0-9-]+")
        raw = path.read_text(encoding="utf-8")
        try:
            meta, body = split_front_matter(raw, path)
        except ContentError as error:
            errors.append(str(error))
            continue
        if body.strip():
            errors.append(f"{where}: gallery entries are front matter only")
        need(meta, where, ("title", "group", "order", "status", "summary"))
        if meta.get("group") not in GROUPS:
            errors.append(f"{where}: group {meta.get('group')!r} is not one of {', '.join(GROUPS)}")
        if not isinstance(meta.get("order"), int):
            errors.append(f"{where}: order must be an integer")
        if meta.get("status") not in STATUSES:
            errors.append(f"{where}: status {meta.get('status')!r} is not one of {', '.join(STATUSES)}")
        deny(where, meta.get("title"), meta.get("summary"), meta.get("kicker"))
        check_visual("gallery", where, meta.get("visual", {"kind": "none"}))
        if not isinstance(meta.get("enter", True), bool):
            errors.append(f"{where}: enter must be true or false")
        elif meta.get("enter") is False and (meta.get("post") or any(l.get("live") for l in meta.get("links", []))):
            errors.append(f"{where}: enter = false is for entries with no live link and no write-up")
        check_proof(where, meta.get("proof"))
        check_links(where, meta.get("links"))
        if BANNED_LINK_RE.search(raw):
            errors.append(f"{where}: links to fly.dev or github.com/SamGalanakis; use brownout.hirsel.ai and public repos")
        content.entries.append(Entry(slug=slug, meta=meta, path=path))

    seen: dict[tuple, str] = {}
    for entry in content.entries:
        key = (entry.meta.get("group"), entry.meta.get("order"))
        if key in seen:
            errors.append(f"content/gallery/{entry.slug}.md: (group, order) {key} is also used by {seen[key]}")
        seen[key] = entry.slug

    for path in collection_files("blog"):
        where = f"content/blog/{path.name}"
        slug = path.stem
        if not SLUG_RE.match(slug):
            errors.append(f"{where}: slug {slug!r} must match [a-z0-9-]+")
        raw = path.read_text(encoding="utf-8")
        try:
            meta, body = split_front_matter(raw, path)
        except ContentError as error:
            errors.append(str(error))
            continue
        need(meta, where, ("title", "lede", "published", "kind", "tags"))
        post = Post(slug=slug, meta=meta, body=body, path=path)
        published, updated = meta.get("published"), meta.get("updated", meta.get("published"))
        if not isinstance(published, dt.date) or isinstance(published, dt.datetime):
            errors.append(f"{where}: published must be a TOML date (YYYY-MM-DD)")
        else:
            post.published = published
            post.updated = updated if isinstance(updated, dt.date) else published
            if post.updated < post.published:
                errors.append(f"{where}: updated is before published")
        tags = meta.get("tags")
        if not isinstance(tags, list) or not all(isinstance(t, str) and t for t in tags):
            errors.append(f"{where}: tags must be a list of strings")
        elif meta.get("kind") in tags:
            errors.append(f"{where}: tag {meta['kind']!r} repeats the kind shown beside the tags")
        deny(where, meta.get("title"), meta.get("lede"))
        if "hero" in meta:
            hero = meta["hero"]
            if "diagram" in hero:
                need(hero, f"{where} hero", ("caption",))
                check_diagram(f"{where} hero", hero.get("diagram"))
            else:
                check_image("blog", f"{where} hero", hero, screenshot=True)
        check_proof(where, meta.get("proof"))
        check_links(where, meta.get("next"))
        if "demo" in meta:
            need(meta["demo"], f"{where} demo", ("label", "href"))
        if BANNED_LINK_RE.search(raw):
            errors.append(f"{where}: links to fly.dev or github.com/SamGalanakis; use brownout.hirsel.ai and public repos")

        lines = strip_fences(body)
        if not any(line.startswith("## ") for line in lines):
            errors.append(f"{where}: a post has at least one `## ` heading")
        if any(line.startswith("# ") for line in lines):
            errors.append(f"{where}: the title comes from front matter; the body has no `# ` heading")
        defs: dict[str, int] = {}
        refs: list[str] = []
        for line in lines:
            if m := SIDENOTE_DEF_LINE_RE.match(line):
                defs[m.group(1)] = defs.get(m.group(1), 0) + 1
                refs.extend(SIDENOTE_REF_ANY_RE.findall(m.group(2)))
                continue
            refs.extend(SIDENOTE_REF_ANY_RE.findall(re.sub(r"`[^`]*`", "", line)))
            if m := FIGURE_LINE_RE.match(line):
                caption, _, source = (m.group(3) or "").partition("|")
                check_image("blog", f"{where} figure", {"src": m.group(2), "alt": m.group(1), "caption": caption.strip(), "source": source.strip()}, screenshot=True)
            if m := DIAGRAM_LINE_RE.match(line):
                check_diagram(f"{where} @diagram", m.group(1))
        for key, count in defs.items():
            if count != 1:
                errors.append(f"{where}: sidenote [^{key}] is defined {count} times")
            if key not in refs:
                errors.append(f"{where}: sidenote [^{key}] is defined but never referenced")
        for key in dict.fromkeys(refs):
            if key not in defs:
                errors.append(f"{where}: sidenote [^{key}] has no definition")
            elif refs.count(key) != 1:
                errors.append(f"{where}: sidenote [^{key}] is referenced {refs.count(key)} times; one reference per note")
        prose = [line for line in lines if not SIDENOTE_DEF_LINE_RE.match(line)]
        post.words = len(re.findall(r"[A-Za-z0-9][A-Za-z0-9'’.-]*", " ".join(prose)))
        content.posts.append(post)

    if len(content.posts) > MAX_POSTS:
        errors.append(f"content/blog: {len(content.posts)} posts; add pagination to /blog/ before post {MAX_POSTS + 1}")

    entry_slugs = {e.slug for e in content.entries}
    post_slugs = {p.slug for p in content.posts}
    for entry in content.entries:
        if (target := entry.meta.get("post")) is not None and target not in post_slugs:
            errors.append(f"content/gallery/{entry.slug}.md: post {target!r} has no content/blog/{target}.md")
    for post in content.posts:
        if (target := post.meta.get("gallery")) is not None and target not in entry_slugs:
            errors.append(f"content/blog/{post.slug}.md: gallery {target!r} has no content/gallery/{target}.md")

    variants = [(name, name, diagram_path(name)) for name in sorted(diagrams)]
    variants += [(name, f"{name}-narrow", narrow_diagram_path(name)) for name in sorted(diagrams) if narrow_diagram_path(name).is_file()]
    for name, id_prefix, path in variants:
        svg = path.read_text(encoding="utf-8")
        where = f"content/diagrams/{path.name}"
        if "viewBox=" not in svg:
            errors.append(f"{where}: needs a viewBox")
        if not diagram_title(svg):
            errors.append(f"{where}: needs a <title>")
        if (n := svg.upper().count(f'FILL="{VERMILION}"')) != 1:
            errors.append(f"{where}: {n} vermilion fills; a diagram marks exactly one component")
        if re.search(r"<(linearGradient|radialGradient|filter)\b", svg):
            errors.append(f"{where}: no gradients or filters")
        for marker_id in re.findall(r'\bid="([^"]+)"', svg):
            if not marker_id.startswith(f"{id_prefix}-"):
                errors.append(f"{where}: id {marker_id!r} must start with {id_prefix}- so ids stay unique on a page")

    content.entries.sort(key=lambda e: (list(GROUPS).index(e.meta.get("group", "live")) if e.meta.get("group") in GROUPS else 9, e.meta.get("order", 0)))
    content.posts.sort(key=lambda p: (-p.published.toordinal(), str(p.meta.get("title", "")).casefold()))
    return content, errors


def load_or_exit() -> Content:
    content, errors = load()
    if errors:
        sys.exit("site_content:\n  " + "\n  ".join(errors))
    return content


# ---------------------------------------------------------------------------------------------
# Rendering

ARROW_OUT = '<span aria-hidden="true">&nbsp;&#8599;</span>'
ARROW_ON = '<span aria-hidden="true">&nbsp;&rarr;</span>'


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def keep_href(url: str, ref: str, spec_files: set[str] | None = None) -> str:
    return url


class Renderer:
    """Holds the Tree-sitter parser and renders entries, posts and their pieces."""

    def __init__(self, content: Content, *, parser, query, ref: str):
        import site_markdown  # needs the grammar binding, so only the --out-dir path imports it

        self.md = site_markdown
        self.content = content
        self.parser = parser
        self.query = query
        self.ref = ref
        self.entries = {e.slug: e for e in content.entries}
        self.posts = {p.slug: p for p in content.posts}
        self.used_images: set[Path] = set()
        self.used_diagrams: set[str] = set()

    # pieces ------------------------------------------------------------------------------

    def inline(self, text: str) -> str:
        return self.md.render_inline(text, self.ref, keep_href)

    def text(self, text: str) -> str:
        """Plain front-matter copy (a title, a lede) as escaped text with typeset quotes."""
        return esc(self.md.smart_quotes(text))

    def link(self, label: str, href: str) -> str:
        external = href.startswith("http")
        return f'<a href="{esc(href)}">{esc(label)}{ARROW_OUT if external else ""}</a>'

    def img(self, collection: str, src: str, alt: str, *, eager: bool, sizes: str, cls: str = "") -> str:
        path = resolve_image(collection, src)
        self.used_images.add(path)
        w, h = image_size(path)
        srcset = ""
        if hi := retina_variant(path):
            self.used_images.add(hi)
            hw, _ = image_size(hi)
            srcset = f' srcset="{image_url(path)} {w}w, {image_url(hi)} {hw}w" sizes="{sizes}"'
        loading = 'loading="eager" fetchpriority="high"' if eager else 'loading="lazy"'
        klass = f' class="{cls}"' if cls else ""
        return (
            f'<img{klass} src="{image_url(path)}"{srcset} width="{w}" height="{h}" alt="{esc(alt)}" '
            f'{loading} decoding="async">'
        )

    def shot(self, collection: str, spec: dict, *, eager: bool, sizes: str) -> str:
        """A screenshot; with `src_dark`, the dark theme shows that capture of it instead."""
        if "src_dark" not in spec:
            return self.img(collection, spec["src"], spec["alt"], eager=eager, sizes=sizes)
        return self.img(collection, spec["src"], spec["alt"], eager=eager, sizes=sizes, cls="shot-light") + self.img(
            collection, spec["src_dark"], spec["alt"], eager=False, sizes=sizes, cls="shot-dark"
        )

    def caption(self, number: int, caption: str, source: str) -> str:
        src = f' <span class="fig-src">&middot; {self.inline(source)}</span>' if source else ""
        return f'<figcaption><span class="fig-no">FIG {number}</span>{self.inline(caption)}{src}</figcaption>'

    def diagram_svg(self, name: str) -> str:
        self.used_diagrams.add(name)

        def inline(path: Path, cls: str) -> str:
            svg = re.sub(r"<\?xml[^>]*>\s*", "", path.read_text(encoding="utf-8")).strip()
            attrs = f'role="img" aria-label="{esc(diagram_title(svg))}" ' + (f'class="{cls}" ' if cls else "")
            return svg.replace("<svg ", f"<svg {attrs}", 1)

        narrow = narrow_diagram_path(name)
        if not narrow.is_file():
            return inline(diagram_path(name), "")
        return inline(diagram_path(name), "dg-wide") + inline(narrow, "dg-narrow")

    @staticmethod
    def mat(inner: str, enter: dict | None) -> str:
        """The plate's mat; with `enter` (href, label, badge) the whole mat is a link to it."""
        if enter is None:
            return f'<div class="mat">{inner}</div>'
        return (
            f'<a class="mat mat-link" href="{esc(enter["href"])}" aria-label="{esc(enter["aria"])}">'
            f'{inner}<span class="mat-badge" aria-hidden="true">{enter["badge"]}</span></a>'
        )

    def screenshot_plate(self, collection, spec, number, *, eager, wide=False, hero=False, sizes, enter=None) -> str:
        cls = "plate" + (" wide" if wide else "") + (" hero" if hero else "")
        return (
            f'<figure class="{cls}">'
            + self.mat(self.shot(collection, spec, eager=eager, sizes=sizes), enter)
            + self.caption(number, spec["caption"], spec.get("source", ""))
            + "</figure>"
        )

    def diagram_plate(self, name, caption, number, *, wide=False, hero=False, enter=None) -> str:
        cls = "plate diagram" + (" wide" if wide else "") + (" hero" if hero else "")
        return (
            f'<figure class="{cls}">{self.mat(self.diagram_svg(name), enter)}'
            + self.caption(number, caption, "")
            + "</figure>"
        )

    def proof(self, facts: list[dict] | None) -> str:
        if not facts:
            return ""
        sources = list(dict.fromkeys(f["source"] for f in facts))
        numbered = len(sources) > 1
        cells = []
        for fact in facts:
            sup = f'<sup>{sources.index(fact["source"]) + 1}</sup>' if numbered else ""
            cells.append(f'<div><dt>{self.inline(fact["label"])}</dt><dd>{esc(fact["value"])}{sup}</dd></div>')
        if numbered:
            src = " &middot; ".join(
                f'<span class="src-no">{i}</span>&nbsp;{self.inline(s)}' for i, s in enumerate(sources, 1)
            )
            src_html = f'<p class="proof-src">Sources: {src}</p>'
        else:
            src_html = f'<p class="proof-src">Source: {self.inline(sources[0])}</p>'
        return f'<dl class="proof n{len(facts)}">{"".join(cells)}</dl>{src_html}'

    def code(self, code: str, lang: str, label: str) -> str:
        lines = code.strip("\n").splitlines()
        return self.md.render_code_card(lines, lang, self.parser, self.query, label)

    def live_link(self, entry: Entry) -> dict | None:
        return next((link for link in entry.meta.get("links", []) if link.get("live")), None)

    def gallery_strip(self, post: Post) -> str:
        parts = []
        if slug := post.meta.get("gallery"):
            entry = self.entries[slug]
            parts.append(f'<a href="/gallery/#{slug}">{self.text(entry.meta["title"])}{ARROW_ON}</a>')
            if live := self.live_link(entry):
                parts.append(self.link(live["label"], live["href"]))
            label = "From the gallery"
        elif demo := post.meta.get("demo"):
            parts.append(self.link(demo["label"], demo["href"]))
            label = "Try it"
        if not parts:
            return ""
        return f'<p class="from-gallery"><span class="fg-label">{label}</span>{"".join(parts)}</p>'

    # gallery ----------------------------------------------------------------------------

    def gallery_page(self) -> str:
        from site_docs_theme import CONTENT_CSS, GALLERY_CSS, render_page, render_sidebar

        figure = 0
        first_plate = True
        groups_html: list[str] = []
        sidebar_groups = []
        for key, (number, label) in GROUPS.items():
            members = [e for e in self.content.entries if e.meta["group"] == key]
            if not members:
                continue
            sidebar_groups.append(
                (number, label, [(e.slug, e.meta["title"], e.meta["status"], "post" in e.meta) for e in members])
            )
            sections = []
            for entry in members:
                m = entry.meta
                links = m.get("links", [])
                ordered = [l for l in links if l.get("live")]
                if post := m.get("post"):
                    ordered.append({"label": "Read the write-up", "href": f"/blog/{post}/", "post": True})
                ordered += [l for l in links if not l.get("live")]
                # The entry's way in: its live link, else its write-up, else its first link. The
                # banner, the title and the call to action all lead there. `enter = false` marks an
                # entry whose links are peers with no single way in.
                primary, rest = (ordered[0], ordered[1:]) if ordered and m.get("enter", True) else (None, ordered)
                enter = None
                if primary is not None:
                    external = primary["href"].startswith("http")
                    arrow = "&#8599;" if external else "&rarr;"
                    verb = "Open live" if primary.get("live") else ("Read" if primary.get("post") else "Open")
                    enter = {
                        "href": primary["href"],
                        "aria": f'{m["title"]}: {primary["label"]}',
                        "badge": f"{verb}&nbsp;{arrow}",
                        "cta": f'<a class="entry-go{" live" if primary.get("live") else ""}" href="{esc(primary["href"])}">'
                        f'{esc(primary["label"])}<span class="go-arrow" aria-hidden="true">{arrow}</span></a>',
                    }
                visual = m.get("visual", {"kind": "none"})
                kind = visual.get("kind", "none")
                if kind == "screenshot":
                    figure += 1
                    visual_html = self.screenshot_plate(
                        "gallery", visual, figure, eager=first_plate, enter=enter,
                        sizes="(min-width: 1180px) 744px, (min-width: 961px) calc(100vw - 360px), calc(100vw - 32px)",
                    )
                    first_plate = False
                elif kind == "diagram":
                    figure += 1
                    visual_html = self.diagram_plate(visual["name"], visual["caption"], figure, enter=enter)
                elif kind == "code":
                    # Code stays selectable text, so it is never wrapped in a link.
                    visual_html = self.code(visual["code"], visual.get("lang", "hirsel"), f"gallery/{entry.slug}")
                    if visual.get("caption"):
                        visual_html += f'<p class="code-src">{self.inline(visual["caption"])}</p>'
                else:
                    visual_html = ""
                links_html = "".join(
                    f'<li><a href="{esc(l["href"])}">{esc(l["label"])}{ARROW_ON}</a></li>'
                    if l.get("post") or l["href"].startswith("/")
                    else f"<li>{self.link(l['label'], l['href'])}</li>"
                    for l in rest
                )
                kicker = f'<p class="kicker">{self.inline(m["kicker"])}</p>' if m.get("kicker") else ""
                title = self.text(m["title"])
                if enter is not None:
                    title = f'<a class="entry-title" href="{esc(enter["href"])}">{title}</a>'
                sections.append(
                    f'<section class="entry" id="{entry.slug}" aria-labelledby="{entry.slug}-title">'
                    f'<div class="entry-head"><div class="entry-name">{kicker}'
                    f'<h3 id="{entry.slug}-title">{title}'
                    f'<a class="anchor" href="#{entry.slug}" aria-label="Link to {esc(m["title"])}">#</a></h3></div>'
                    + (enter["cta"] if enter is not None else "")
                    + "</div>"
                    f"{visual_html}"
                    f'<p class="summary">{self.inline(m["summary"])}</p>'
                    f'{self.proof(m.get("proof"))}'
                    + (f'<ul class="links-row">{links_html}</ul>' if links_html else "")
                    + "</section>"
                )
            groups_html.append(
                f'<section class="part" id="{key}" aria-labelledby="{key}-title">'
                f'<p class="part-no">{number}</p><h2 class="part-title" id="{key}-title">{esc(label)}</h2>'
                + "".join(sections)
                + "</section>"
            )
        return render_page(
            slug="/gallery/",
            title="Gallery — Hirsel",
            description=(
                "Services, protocols and libraries written in Hirsel: the Brownout robot arena, the "
                "pkg.hirsel.ai registry, Runner and Store, HTTP/2, real-time media, codecs and hirsel.ai itself."
            ),
            heading="Built in Hirsel",
            lead=(
                "Services, protocols and libraries written in Hirsel. Each one runs with the capabilities its "
                "manifest grants, inside bounded memory, and is tested deterministically."
            ),
            body_html=f'<div class="gallery">{"".join(groups_html)}</div>',
            nav_key="gallery",
            nav="site",
            sidebar_html=render_sidebar(sidebar_groups, mode="gallery"),
            pager=(None, None),
            ref=self.ref,
            markdown_alternates=[],
            og_type="website",
            jsonld_type="CollectionPage",
            breadcrumb=[("Gallery", f"{ORIGIN}/gallery/")],
            extra_css=CONTENT_CSS + GALLERY_CSS + ".hero-doc:has(+.gallery){border-bottom:0;margin-bottom:0}",
        )

    # blog -------------------------------------------------------------------------------

    def blog_index(self) -> str:
        from site_docs_theme import READING_CSS, TOPO_ACCENT_SVG, render_page

        rows = []
        for post in self.content.posts:
            m = post.meta
            chip = '<span class="chip-gal">&#8627; gallery</span>' if m.get("gallery") else ""
            tags = "".join(f"<li>{esc(t)}</li>" for t in m["tags"])
            rows.append(
                f'<li><a class="post-row" href="/blog/{post.slug}/">'
                f'<span class="row-meta"><span>{esc(m["kind"].capitalize())} &middot; <time datetime="{post.published.isoformat()}">{post.published.isoformat()}</time>'
                f" &middot; {post.minutes} min read</span>{chip}</span>"
                f'<span class="row-title">{self.text(m["title"])}</span>'
                f'<span class="row-lede">{self.text(m["lede"])}</span>'
                f'<span class="row-foot"><ul class="tags" aria-label="Tags">{tags}</ul><span class="row-arrow" aria-hidden="true">&rarr;</span></span>'
                "</a></li>"
            )
        body = (
            '<div class="col blog-index"><div class="hero-doc">'
            f"{TOPO_ACCENT_SVG}"
            "<h1>Writing</h1>"
            "<p class=\"lead\">Notes on Hirsel&rsquo;s language, compiler, runtime, and the systems built with it. "
            f'<a href="/blog/feed.xml">Atom feed{ARROW_OUT}</a></p></div>'
            f'<ol class="post-list">{"".join(rows)}</ol></div>'
        )
        return render_page(
            slug="/blog/",
            title="Blog — Hirsel",
            description="Notes on Hirsel’s language, compiler, runtime, and the systems built with it.",
            heading="",
            lead="",
            body_html=body,
            nav_key="blog",
            nav="site",
            sidebar_html="",
            pager=(None, None),
            ref=self.ref,
            markdown_alternates=[f"/blog/{p.slug}.md" for p in self.content.posts],
            shell="reading",
            og_type="website",
            jsonld_type="Blog",
            breadcrumb=[("Blog", f"{ORIGIN}/blog/")],
            head_links=['<link rel="alternate" type="application/atom+xml" title="Hirsel blog" href="/blog/feed.xml">'],
            extra_css=READING_CSS,
        )

    def post_page(self, post: Post, older: Post | None, newer: Post | None) -> str:
        from site_docs_theme import CONTENT_CSS, READING_CSS, render_page

        m = post.meta
        figure = 0
        sidenotes: dict[str, str] = {}
        order: list[str] = []
        for line in strip_fences(post.body):
            if d := SIDENOTE_DEF_LINE_RE.match(line):
                sidenotes[d.group(1)] = d.group(2)

        def sidenote(key: str) -> str:
            order.append(key)
            n = len(order)
            return (
                f'<button class="sn-ref" type="button" aria-expanded="false" aria-controls="sn-{n}" '
                f'aria-label="Sidenote {n}">{n}</button>'
                f'<span class="sidenote" id="sn-{n}" role="note"><span class="sn-no" aria-hidden="true">{n}</span>'
                f"{self.md.render_inline(sidenotes[key], self.ref, keep_href)}</span>"
            )

        def figure_block(alt: str, src: str, caption: str, source: str, wide: bool) -> str:
            nonlocal figure
            figure += 1
            return self.screenshot_plate(
                "blog", {"src": src, "alt": alt, "caption": caption, "source": source}, figure,
                eager=False, wide=wide, sizes="(min-width: 1100px) 704px, calc(100vw - 32px)",
            )

        def diagram_block(name: str, caption: str) -> str:
            nonlocal figure
            figure += 1
            return self.diagram_plate(name, caption or diagram_title(diagram_path(name).read_text(encoding="utf-8")), figure)

        hero_html = ""
        if hero := m.get("hero"):
            figure += 1
            if "diagram" in hero:
                hero_html = self.diagram_plate(hero["diagram"], hero["caption"], figure, wide=True, hero=True)
            else:
                hero_html = self.screenshot_plate(
                    "blog", hero, figure, eager=True, wide=True, hero=True,
                    sizes="(min-width: 1100px) 992px, calc(100vw - 32px)",
                )

        features = self.md.Features(
            article=True, figure=figure_block, diagram=diagram_block, sidenote=sidenote, callouts=True
        )
        _, body_html, _, _ = self.md.render_markdown(
            post.body,
            parser=self.parser,
            query=self.query,
            ref=self.ref,
            label=f"content/blog/{post.slug}.md",
            used_ids={"sn"},
            href_rewriter=keep_href,
            features=features,
        )
        # Newthought: the opening words of the first paragraph.
        body_html = re.sub(
            r"<p>((?:[^<\s]+\s+){3}[^<\s]+)",
            lambda mt: f'<p><span class="newthought">{mt.group(1)}</span>',
            body_html,
            count=1,
        )

        next_links = m.get("next", [])
        next_html = (
            '<p class="next-row"><span class="fg-label">Where to go next</span>'
            + "".join(self.link(l["label"], l["href"]) for l in next_links)
            + "</p>"
            if next_links
            else ""
        )
        strip = self.gallery_strip(post)
        tags = "".join(f"<li>{esc(t)}</li>" for t in m["tags"])
        dates = f'Published <time datetime="{post.published.isoformat()}">{post.published.isoformat()}</time>'
        if post.updated != post.published:
            dates += f' &middot; Updated <time datetime="{post.updated.isoformat()}">{post.updated.isoformat()}</time>'
        head = (
            '<header class="post-head"><div class="col">'
            f'<h1>{self.text(m["title"])}</h1>'
            f'<p class="lede">{self.inline(m["lede"])}</p>'
            f'<div class="post-meta"><span>{esc(m["kind"].capitalize())} &middot; {dates} &middot; {post.minutes} min read</span>'
            f'<ul class="tags" aria-label="Tags">{tags}</ul></div>'
            f"{strip}"
            "</div></header>"
        )
        prose = (
            '<div class="col prose">'
            f"{hero_html}{self.proof(m.get('proof'))}{body_html}{next_html}{strip}"
            "</div>"
        )
        canonical = f"{ORIGIN}/blog/{post.slug}/"
        extra = {
            "datePublished": post.published.isoformat(),
            "dateModified": post.updated.isoformat(),
            "keywords": m["tags"],
            "author": {"@type": "Organization", "name": "Hirsel", "url": f"{ORIGIN}/"},
            "mainEntityOfPage": canonical,
            "wordCount": post.words,
        }
        if hero and "src" in hero:
            extra["image"] = ORIGIN + image_url(resolve_image("blog", hero["src"]))
        meta_tags = [
            ("article:published_time", post.published.isoformat()),
            ("article:modified_time", post.updated.isoformat()),
            *(("article:tag", t) for t in m["tags"]),
        ]
        return render_page(
            slug=f"/blog/{post.slug}/",
            title=f"{self.md.smart_quotes(m['title'])} — Hirsel blog",
            description=m["lede"],
            heading=self.md.smart_quotes(m["title"]),
            lead="",
            body_html=f'<article class="post">{head}{prose}</article>',
            nav_key="blog",
            nav="site",
            sidebar_html="",
            pager=(
                (f"/blog/{older.slug}/", self.md.smart_quotes(older.meta["title"])) if older else None,
                (f"/blog/{newer.slug}/", self.md.smart_quotes(newer.meta["title"])) if newer else None,
            ),
            ref=self.ref,
            markdown_alternates=[f"/blog/{post.slug}.md"],
            shell="reading",
            main_class="article",
            og_type="article",
            jsonld_type="BlogPosting",
            jsonld_extra=extra,
            breadcrumb=[("Blog", f"{ORIGIN}/blog/"), (m["title"], canonical)],
            article_meta=meta_tags,
            head_links=['<link rel="alternate" type="application/atom+xml" title="Hirsel blog" href="/blog/feed.xml">'],
            extra_css=CONTENT_CSS + READING_CSS,
        )

    def post_markdown(self, post: Post) -> str:
        """The agent-facing alternate: the post's own Markdown with absolute image and diagram URLs."""
        m = post.meta
        lines = [f"# {m['title']}", "", f"> {m['lede']}", ""]
        meta_line = f"Published {post.published.isoformat()}"
        if post.updated != post.published:
            meta_line += f", updated {post.updated.isoformat()}"
        lines += [f"{meta_line}. Tags: {', '.join(m['tags'])}. Web page: {ORIGIN}/blog/{post.slug}/", ""]
        if slug := m.get("gallery"):
            lines += [f"Gallery entry: {ORIGIN}/gallery/#{slug}", ""]
        if hero := m.get("hero"):
            if "diagram" in hero:
                lines += [f"![{hero['caption']}]({ORIGIN}/diagrams/{hero['diagram']}.svg)", ""]
            else:
                url = ORIGIN + image_url(resolve_image("blog", hero["src"]))
                lines += [f"![{hero['alt']}]({url} \"{hero['caption']} | {hero.get('source', '')}\")", ""]
        for fact in m.get("proof", []):
            lines.append(f"- {fact['value']} {fact['label']} (source: {fact['source']})")
        if m.get("proof"):
            lines.append("")
        out: list[str] = []
        fenced = False
        for line in post.body.strip("\n").splitlines():
            if FENCE_LINE_RE.match(line):
                fenced = not fenced
            elif not fenced and (fm := FIGURE_LINE_RE.match(line)):
                url = ORIGIN + image_url(resolve_image("blog", fm.group(2)))
                title = f' "{fm.group(3)}"' if fm.group(3) else ""
                line = f"![{fm.group(1)}]({url}{title})"
            elif not fenced and (dm := DIAGRAM_LINE_RE.match(line)):
                title = dm.group(2) or diagram_title(diagram_path(dm.group(1)).read_text(encoding="utf-8"))
                line = f"![{title}]({ORIGIN}/diagrams/{dm.group(1)}.svg)"
            out.append(line)
        return "\n".join(lines + out) + "\n"

    def feed(self) -> str:
        posts = self.content.posts
        updated = max(p.updated for p in posts).isoformat() + "T00:00:00Z"
        entries = []
        for post in posts:
            m = post.meta
            url = f"{ORIGIN}/blog/{post.slug}/"
            cats = "".join(f'<category term="{esc(t)}"/>' for t in m["tags"])
            entries.append(
                "  <entry>\n"
                f"    <title>{esc(m['title'])}</title>\n"
                f'    <link rel="alternate" type="text/html" href="{url}"/>\n'
                f'    <link rel="alternate" type="text/markdown" href="{ORIGIN}/blog/{post.slug}.md"/>\n'
                f"    <id>{url}</id>\n"
                f"    <published>{post.published.isoformat()}T00:00:00Z</published>\n"
                f"    <updated>{post.updated.isoformat()}T00:00:00Z</updated>\n"
                f"    <summary>{esc(m['lede'])}</summary>\n"
                f"    {cats}\n"
                "  </entry>"
            )
        return (
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<feed xmlns="http://www.w3.org/2005/Atom">\n'
            "  <title>Hirsel blog</title>\n"
            "  <subtitle>Notes on Hirsel’s language, compiler, runtime, and the systems built with it.</subtitle>\n"
            f'  <link rel="self" type="application/atom+xml" href="{ORIGIN}/blog/feed.xml"/>\n'
            f'  <link rel="alternate" type="text/html" href="{ORIGIN}/blog/"/>\n'
            f"  <id>{ORIGIN}/blog/</id>\n"
            f"  <updated>{updated}</updated>\n"
            "  <author><name>Hirsel</name><uri>https://hirsel.ai/</uri></author>\n"
            + "\n".join(entries)
            + "\n</feed>\n"
        )

    def pages(self) -> dict[str, str]:
        out = {"gallery/index.html": self.gallery_page(), "blog/index.html": self.blog_index()}
        posts = self.content.posts
        for i, post in enumerate(posts):
            newer = posts[i - 1] if i > 0 else None
            older = posts[i + 1] if i + 1 < len(posts) else None
            out[f"blog/{post.slug}/index.html"] = self.post_page(post, older, newer)
            out[f"blog/{post.slug}.md"] = self.post_markdown(post)
        out["blog/feed.xml"] = self.feed()
        return out


# ---------------------------------------------------------------------------------------------
# Entry points


def write_site(out_dir: Path, ref: str) -> None:
    content = load_or_exit()
    from site_grammar import ensure_binding, load_grammar

    ensure_binding(__file__)
    with tempfile.TemporaryDirectory(prefix="site-content-") as temp:
        _grammar, parser, query = load_grammar(temp)
        renderer = Renderer(content, parser=parser, query=query, ref=ref)
        pages = renderer.pages()
    for rel, text in pages.items():
        dest = out_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(text, encoding="utf-8")
    for path in sorted(renderer.used_images):
        dest = out_dir / path.relative_to(CONTENT.resolve())
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)
    (out_dir / "diagrams").mkdir(exist_ok=True)
    for svg in sorted((CONTENT / "diagrams").glob("*.svg")):
        shutil.copyfile(svg, out_dir / "diagrams" / svg.name)


def prepare_image(argv: list[str]) -> None:
    ap = argparse.ArgumentParser(prog="site_content.py prepare-image", description="Convert a capture to WebP with cwebp.")
    ap.add_argument("src", type=Path)
    ap.add_argument("--dir", choices=("gallery", "blog"), required=True)
    ap.add_argument("--slug", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--quality", type=int, default=82)
    ap.add_argument("--width", type=int, default=1600, help="resize to this width (0 keeps the source width)")
    args = ap.parse_args(argv)
    if not SLUG_RE.match(args.slug) or not SLUG_RE.match(args.name):
        sys.exit("prepare-image: --slug and --name match [a-z0-9-]+")
    cwebp = shutil.which("cwebp")
    if cwebp is None:
        sys.exit("prepare-image: cwebp is not on PATH (libwebp tools)")
    dest = CONTENT / args.dir / "img" / args.slug / f"{args.name}.webp"
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [cwebp, "-quiet", "-metadata", "none", "-q", str(args.quality), "-m", "6", "-sharp_yuv"]
    if args.width:
        cmd += ["-resize", str(args.width), "0"]
    subprocess.run([*cmd, str(args.src), "-o", str(dest)], check=True)
    w, h = image_size(dest)
    size = dest.stat().st_size
    print(f"{dest.relative_to(ROOT)}: {w}x{h}, {size} bytes")
    if size > MAX_IMAGE_BYTES:
        sys.exit(f"prepare-image: {size} bytes is over the {MAX_IMAGE_BYTES}-byte limit; lower --quality or --width")


def main() -> None:
    if sys.argv[1:2] == ["prepare-image"]:
        prepare_image(sys.argv[2:])
        return
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="run the content laws")
    mode.add_argument("--out-dir", type=Path, metavar="DIR", help="write the generated pages into DIR")
    ap.add_argument("--release-tag", metavar="TAG")
    args = ap.parse_args()
    if args.check:
        content = load_or_exit()
        print(f"site_content: ok ({len(content.entries)} gallery entries, {len(content.posts)} posts)")
        return
    write_site(args.out_dir, args.release_tag or "main")


if __name__ == "__main__":
    main()
