#!/usr/bin/env python3
"""Generate the gallery's own pages, /gallery/<slug>/, from content/gallery/<slug>/.

A gallery page belongs to the gallery entry content/gallery/<slug>.md, which links to
/gallery/<slug>/. Its directory holds page.html (the page body), page.css, page.js (the page's
inline script) and in src/ the Hirsel sources the page shows, copied verbatim from the page's
repository at its commit. A playable page also has a compute worker and the generated Hirsel SDK
in wasm/ (compute.wasm and its loader, copied byte for byte from the system's build).

Page bodies may use these placeholders: {{code:NAME}} (src/NAME.hirsel, highlighted with the
Hirsel grammar), {{lines:NAME}} (its line count), {{wasm_bytes}} (the size of wasm/compute.wasm,
playable pages only), {{commit}} and {{commit_short}}. A page body may show the gallery's images
by their URL, /gallery/img/<slug>/NAME.webp; each one it names is published with it.

  site_gallery_pages.py --check
      Run the laws and exit non-zero on any breach. Needs no Hirsel checkout.
  site_gallery_pages.py --out-dir DIR [--release-tag TAG]
      Write each page, its images, worker and wasm/ into DIR/gallery/. Code is highlighted with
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
# The generated SDK, published together: the loader pins the module's SHA-256. Every file in
# wasm/ is published; these are the ones each playable page must have.
SDK_FILES = ("compute.wasm", "index.js", "index.d.ts", "codec.js", "package.json")
PLACEHOLDER_RE = re.compile(r"\{\{([a-z_]+)(?::([a-z0-9_-]+))?\}\}")
ARTIFACT_HASH_RE = re.compile(r'artifactHash = "([0-9a-f]{64})"')
IMAGE_URL_RE = re.compile(r'/gallery/img/([a-z0-9-]+/[a-z0-9-]+\.(?:webp|png))')
MAX_IMAGE_BYTES = 450 * 1000


@dataclass(frozen=True)
class Page:
    slug: str
    title: str
    description: str
    # The repository the sources in src/ are copied from, at `commit`.
    repo: str
    commit: str
    sources: tuple[str, ...]
    # A playable page's compute worker; it runs wasm/compute.wasm. None for a write-up.
    worker: str | None = None


PAGES = (
    Page(
        slug="payment-ledger",
        title="Double-entry payment ledger",
        description=(
            "The textbook payment system as one Hirsel Place per merchant, with marketplace splits "
            "across merchants and fleet failover, live in the browser as a Wasm module."
        ),
        repo="hirsel-lang/systems",
        commit="a200ad771bd113935a887fd4e7313864b7272e1e",
        sources=("ledger", "split", "fleet", "world", "place", "checkout", "participant", "reconciliation"),
        worker="ledger-worker.js",
    ),
    Page(
        slug="workflow-engine",
        title="Durable workflow & job engine",
        description=(
            "Keyed durable steps, a PSP concurrency quota, fanout with a dead-letter queue and a "
            "versioned status outbox in one Hirsel Place, live in the browser as a Wasm module."
        ),
        repo="hirsel-lang/systems",
        commit="dfb2e88387083e1339db084359c5d4e77c61b123",
        sources=("worker", "place", "receiver", "world", "audit", "order", "browser", "schedules"),
        worker="workflow-worker.js",
    ),
    Page(
        slug="js",
        title="JavaScript & TypeScript VM",
        description=(
            "A deterministic JavaScript and TypeScript VM written in Hirsel for agent Code Mode, "
            "compiled to one zero-import Wasm32 module. Run scripts in your browser under hard step, "
            "memory, and depth budgets."
        ),
        repo="hirsel-lang/js",
        commit="d5fe58e5041dd6a7db3fc0e11f8a8f3ef74dd88e",
        sources=("js", "cell_types"),
        worker="js-worker.js",
    ),
    Page(
        slug="checkboxes",
        title="One million checkboxes",
        description=(
            "A shared million-box board served by one native Hirsel binary at checkboxes.hirsel.ai: "
            "one Place, its Store and a live feed, measured against a hand-written Rust server."
        ),
        repo="hirsel-lang/checkboxes",
        commit="fc8947f52f2a760ee8a37af2c4038755928ade11",
        sources=("main", "rules"),
    ),
)


def images(page: Page) -> list[str]:
    """The gallery images page.html shows, as paths under content/gallery/img/."""
    body = GALLERY / page.slug / "page.html"
    if not body.is_file():
        return []
    return sorted(set(IMAGE_URL_RE.findall(body.read_text(encoding="utf-8"))))


def check() -> list[str]:
    errors: list[str] = []
    for page in PAGES:
        base = GALLERY / page.slug
        where = f"content/gallery/{page.slug}"
        entry = GALLERY / f"{page.slug}.md"
        if not entry.is_file():
            errors.append(f"{where}.md: missing; a gallery page belongs to a gallery entry")
        else:
            from site_content import ContentError, split_front_matter

            text = entry.read_text(encoding="utf-8")
            try:
                meta, _ = split_front_matter(text, entry)
            except ContentError as error:
                meta = {}
                errors.append(str(error))
            if not any(l.get("href") == f"/gallery/{page.slug}/" for l in meta.get("links", [])):
                errors.append(f"{where}.md: it has no link to /gallery/{page.slug}/")
            module = base / "wasm" / "compute.wasm"
            if page.worker and module.is_file() and f"{module.stat().st_size:,}" not in text:
                errors.append(f"{where}.md: does not state compute.wasm's size, {module.stat().st_size:,} B")
        for name in ("page.html", "page.css", "page.js") + ((page.worker,) if page.worker else ()):
            if not (base / name).is_file():
                errors.append(f"{where}/{name}: missing")
        if page.worker is None and (base / "wasm").exists():
            errors.append(f"{where}/wasm: a page with no worker has no Wasm module")
        for name in SDK_FILES if page.worker else ():
            if not (base / "wasm" / name).is_file():
                errors.append(f"{where}/wasm/{name}: missing")
        loader, module = base / "wasm" / "index.js", base / "wasm" / "compute.wasm"
        if page.worker and loader.is_file() and module.is_file():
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
        for rel in images(page):
            image = GALLERY / "img" / rel
            if not image.is_file():
                errors.append(f"{where}/page.html: shows /gallery/img/{rel}, which does not exist")
            elif image.stat().st_size > MAX_IMAGE_BYTES:
                errors.append(f"content/gallery/img/{rel}: {image.stat().st_size} bytes; the limit is {MAX_IMAGE_BYTES}")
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
                elif key == "wasm_bytes" and page.worker is None:
                    errors.append(f"{where}/page.html: {m.group(0)} on a page with no Wasm module")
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


def fill(text: str, page: Page, parser, query) -> str:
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
            return page.commit
        if key == "commit_short":
            return page.commit[:7]
        raise ValueError(m.group(0))

    return PLACEHOLDER_RE.sub(sub, text)


def write_site(out_dir: Path, ref: str) -> None:
    check_or_exit()
    from site_docs_theme import READING_CSS, render_page
    from site_grammar import ensure_binding, load_grammar
    from site_typography import smart_quotes_html

    ensure_binding(__file__)
    pages: dict[str, str] = {}
    with tempfile.TemporaryDirectory(prefix="site-gallery-pages-") as temp:
        _grammar, parser, query = load_grammar(temp)
        for page in PAGES:
            base = GALLERY / page.slug
            body = fill(smart_quotes_html(base.joinpath("page.html").read_text(encoding="utf-8")), page, parser, query)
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
                main_class="gallery-page",
            )
    for rel, text in pages.items():
        dest = out_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(text, encoding="utf-8")
    for page in PAGES:
        base, dest = GALLERY / page.slug, out_dir / "gallery" / page.slug
        for rel in images(page):
            image = out_dir / "gallery" / "img" / rel
            image.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(GALLERY / "img" / rel, image)
        if page.worker is None:
            continue
        shutil.copyfile(base / page.worker, dest / page.worker)
        (dest / "wasm").mkdir(exist_ok=True)
        for source in sorted((base / "wasm").iterdir()):
            shutil.copyfile(source, dest / "wasm" / source.name)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="run the laws")
    mode.add_argument("--out-dir", type=Path, metavar="DIR", help="write the generated pages into DIR")
    ap.add_argument("--release-tag", metavar="TAG")
    args = ap.parse_args()
    if args.check:
        check_or_exit()
        print(f"site_gallery_pages: ok ({len(PAGES)} page(s))")
        return
    write_site(args.out_dir, args.release_tag or "main")


if __name__ == "__main__":
    main()
