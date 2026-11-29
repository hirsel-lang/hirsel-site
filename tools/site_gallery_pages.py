#!/usr/bin/env python3
"""Generate the gallery's playable pages, /gallery/<slug>/, from content/gallery/<slug>/.

A playable page belongs to the gallery entry content/gallery/<slug>.md, whose live link points at
/gallery/<slug>/. Its directory holds page.html (the page body), page.css, page.js (the page's
inline script), the compute worker, the generated Hirsel SDK in wasm/ (compute.wasm and its loader,
copied byte for byte from the system's build), and in src/ the Hirsel sources the page shows,
copied verbatim from the system's repository at SYSTEMS_COMMIT.

Page bodies may use these placeholders: {{code:NAME}} (src/NAME.hirsel, highlighted with the
Hirsel grammar), {{lines:NAME}} (its line count), {{wasm_bytes}} (the size of wasm/compute.wasm),
{{commit}} and {{commit_short}}.

  site_gallery_pages.py --check
      Run the laws and exit non-zero on any breach. Needs no Hirsel checkout.
  site_gallery_pages.py --out-dir DIR [--release-tag TAG]
      Write each page, its worker and wasm/ into DIR/gallery/<slug>/. Code is highlighted with
      the Tree-sitter grammar of the Hirsel checkout (HIRSEL_REPO).
"""

from __future__ import annotations

import argparse
import hashlib
import re
import shutil
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GALLERY = ROOT / "content" / "gallery"
ORIGIN = "https://hirsel.ai"
SYSTEMS_COMMIT = "7782c72f017c12306241820ba8a4f749944f11f4"
# The generated SDK, published together: the loader pins the module's SHA-256.
SDK_FILES = ("compute.wasm", "index.js", "index.d.ts", "codec.js", "package.json")
PLACEHOLDER_RE = re.compile(r"\{\{([a-z_]+)(?::([a-z0-9-]+))?\}\}")
ARTIFACT_HASH_RE = re.compile(r'artifactHash = "([0-9a-f]{64})"')


@dataclass(frozen=True)
class Playable:
    slug: str
    title: str
    description: str
    worker: str
    sources: tuple[str, ...]


PLAYABLE = (
    Playable(
        slug="payment-ledger",
        title="Double-entry payment ledger",
        description=(
            "A double-entry payment ledger in Hirsel: six merchant Places on three hosts, idempotent "
            "retries, epoch fencing and tiered storage, running live as a Hirsel-compiled Wasm module."
        ),
        worker="ledger-worker.js",
        sources=("place", "ledger", "world"),
    ),
)


def check() -> list[str]:
    errors: list[str] = []
    for page in PLAYABLE:
        base = GALLERY / page.slug
        where = f"content/gallery/{page.slug}"
        entry = GALLERY / f"{page.slug}.md"
        if not entry.is_file():
            errors.append(f"{where}.md: missing; a playable page belongs to a gallery entry")
        else:
            from site_content import ContentError, split_front_matter

            text = entry.read_text(encoding="utf-8")
            try:
                meta, _ = split_front_matter(text, entry)
            except ContentError as error:
                meta = {}
                errors.append(str(error))
            if not any(l.get("live") and l.get("href") == f"/gallery/{page.slug}/" for l in meta.get("links", [])):
                errors.append(f"{where}.md: its live link is not /gallery/{page.slug}/")
            module = base / "wasm" / "compute.wasm"
            if module.is_file() and f"{module.stat().st_size:,}" not in text:
                errors.append(f"{where}.md: does not state compute.wasm's size, {module.stat().st_size:,} B")
        for name in ("page.html", "page.css", "page.js", page.worker):
            if not (base / name).is_file():
                errors.append(f"{where}/{name}: missing")
        for name in SDK_FILES:
            if not (base / "wasm" / name).is_file():
                errors.append(f"{where}/wasm/{name}: missing")
        loader, module = base / "wasm" / "index.js", base / "wasm" / "compute.wasm"
        if loader.is_file() and module.is_file():
            pinned = ARTIFACT_HASH_RE.search(loader.read_text(encoding="utf-8"))
            actual = hashlib.sha256(module.read_bytes()).hexdigest()
            if pinned is None:
                errors.append(f"{where}/wasm/index.js: no artifactHash")
            elif pinned.group(1) != actual:
                # The loader refuses the module at runtime: copy the SDK files together.
                errors.append(f"{where}/wasm/compute.wasm: SHA-256 {actual} is not the loader's {pinned.group(1)}")
        for name in page.sources:
            if not (base / "src" / f"{name}.hirsel").is_file():
                errors.append(f"{where}/src/{name}.hirsel: missing")
        script = base / "page.js"
        if script.is_file() and "</script" in script.read_text(encoding="utf-8").lower():
            errors.append(f"{where}/page.js: contains </script")
        body = base / "page.html"
        if body.is_file():
            text = body.read_text(encoding="utf-8")
            if "{{" in PLACEHOLDER_RE.sub("", text):
                errors.append(f"{where}/page.html: malformed placeholder")
            for m in PLACEHOLDER_RE.finditer(text):
                key, arg = m.group(1), m.group(2)
                if key in ("code", "lines") and arg not in page.sources:
                    errors.append(f"{where}/page.html: {m.group(0)} names no source")
                elif key not in ("code", "lines", "wasm_bytes", "commit", "commit_short"):
                    errors.append(f"{where}/page.html: unknown placeholder {m.group(0)}")
    return errors


def check_or_exit() -> None:
    errors = check()
    if errors:
        for error in errors:
            print(f"site_gallery_pages: {error}", file=sys.stderr)
        sys.exit(f"site_gallery_pages: {len(errors)} breach(es)")


def code_panel(lines: list[str], parser, query, label: str) -> str:
    import site_markdown

    inner, _ = site_markdown.highlight_hirsel_html(lines, parser, query, label)
    return f'<pre class="pl-code"><code>{inner}</code></pre>'


def fill(text: str, page: Playable, parser, query) -> str:
    base = GALLERY / page.slug

    def sub(m: re.Match) -> str:
        key, arg = m.group(1), m.group(2)
        if key in ("code", "lines"):
            lines = (base / "src" / f"{arg}.hirsel").read_text(encoding="utf-8").splitlines()
            if key == "lines":
                return str(len(lines))
            return code_panel(lines, parser, query, f"gallery/{page.slug}/{arg}")
        if key == "wasm_bytes":
            return f"{(base / 'wasm' / 'compute.wasm').stat().st_size:,}"
        if key == "commit":
            return SYSTEMS_COMMIT
        if key == "commit_short":
            return SYSTEMS_COMMIT[:7]
        raise ValueError(m.group(0))

    return PLACEHOLDER_RE.sub(sub, text)


def write_site(out_dir: Path, ref: str) -> None:
    check_or_exit()
    from site_docs_theme import READING_CSS, render_page
    from site_grammar import ensure_binding, load_grammar

    ensure_binding(__file__)
    pages: dict[str, str] = {}
    with tempfile.TemporaryDirectory(prefix="site-gallery-pages-") as temp:
        _grammar, parser, query = load_grammar(temp)
        for page in PLAYABLE:
            base = GALLERY / page.slug
            body = fill(base.joinpath("page.html").read_text(encoding="utf-8"), page, parser, query)
            script = base.joinpath("page.js").read_text(encoding="utf-8")
            pages[f"gallery/{page.slug}/index.html"] = render_page(
                slug=f"/gallery/{page.slug}/",
                title=f"{page.title} — Hirsel gallery",
                description=page.description,
                eyebrow="",
                heading="",
                lead="",
                body_html=f"{body}\n<script>\n{script}\n</script>",
                nav_key="gallery",
                nav="site",
                sidebar_html="",
                pager=(None, None),
                ref=ref,
                markdown_alternates=[],
                shell="reading",
                og_type="article",
                jsonld_type="TechArticle",
                breadcrumb=[("Gallery", f"{ORIGIN}/gallery/"), (page.title, f"{ORIGIN}/gallery/{page.slug}/")],
                extra_css=READING_CSS + base.joinpath("page.css").read_text(encoding="utf-8"),
                main_class="playable",
            )
    for rel, text in pages.items():
        dest = out_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(text, encoding="utf-8")
    for page in PLAYABLE:
        base, dest = GALLERY / page.slug, out_dir / "gallery" / page.slug
        shutil.copyfile(base / page.worker, dest / page.worker)
        (dest / "wasm").mkdir(exist_ok=True)
        for name in SDK_FILES:
            shutil.copyfile(base / "wasm" / name, dest / "wasm" / name)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="run the laws")
    mode.add_argument("--out-dir", type=Path, metavar="DIR", help="write the generated pages into DIR")
    ap.add_argument("--release-tag", metavar="TAG")
    args = ap.parse_args()
    if args.check:
        check_or_exit()
        print(f"site_gallery_pages: ok ({len(PLAYABLE)} playable page(s))")
        return
    write_site(args.out_dir, args.release_tag or "main")


if __name__ == "__main__":
    main()
