#!/usr/bin/env python3
"""Emit the agent-facing documents into a built site directory.

Writes the Markdown alternate of every docs route in tools/site_routes.py (for example
/primer.md, /cookbook.md, /api-index.md, /docs/places.md, /docs/std/http.md and
/docs/spec/ownership.md), plus llms.txt, llms-full.txt and sitemap.xml, into --out-dir.
Hirsel sources come from the checkout named by HIRSEL_REPO, read at --ref (git for a release
tag, the working tree for main). Site-authored guides come from content/docs/. The gallery and
blog rows of llms.txt and sitemap.xml come from this repository's content/ and the gallery
pages named in tools/site_data.py. Nothing is written into either repository.

The install selector's commands come from --install-matrix (tools/install_matrix.py, written by
build_site.py).

Usage: tools/site_sync.py --ref REF --out-dir DIR --install-matrix JSON [--lastmod YYYY-MM-DD]
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import subprocess
import sys

import install_matrix
import site_data
import site_routes
from docs_edition import EDITIONS, tag_key
from site_checks import render_cli_status
from site_routes import ORIGIN, Manifest, Route, bootstrap_tag, expand_site_source, qualified_tag, release_banner, resolve_doc_link

GITHUB = "https://github.com/hirsel-lang/hirsel/"

FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
LINK_RE = re.compile(r"(\]\()([^)\s]+)(\))")
REF_DEF_RE = re.compile(r"^(\s*\[[^\]^]+\]:\s+)(\S+)(.*)$")
CODE_SPAN_RE = re.compile(r"(`+[^`]*`+)")

# Guide alternates listed under "Guides" in llms.txt, with one line on what each covers.
GUIDE_NOTES = {
    "/docs/install/": "install the toolchain, pin a release or uninstall",
    "/docs/quickstart/": "first day: install, run, add a library, test and record",
    "/docs/why/": "what Hirsel is for and the trade-offs it makes",
    "/docs/status/": "pre-1.0 compatibility policy, readiness by area, and path toward 1.0",
    "/docs/editors/": "editor support: VS Code, Cursor, Zed and Neovim",
    "/docs/faq/": "common questions, including platform support",
    "/docs/places/": "build a stateful backend as a Place",
    "/docs/place-store/": "Store architecture, durability, S3-compatible Bucket Places, indexes, Tiered collections, projectors, forks and operator commands",
    "/docs/fleet-and-scaling/": "scaling past one Place with Place Classes, tenants@1, cross-Place outboxes, exact-version forks and Fleet moves",
    "/docs/deploy/": "package a Place and run a test deployment on a Hirsel host",
    "/docs/packages/": "browse, audit and publish registry packages",
    "/docs/foreign/": "four-layer ecosystem, Wasmtime-contained Foreign and audited native archives",
    "/docs/examples/": "worked examples of the language",
    "/docs/building/": "build, run, test, profile and cross-compile",
    "/docs/testing-and-simulation/": "hirsel test, std.prop, std.model, law strength, std.sim deterministic simulation and replay tapes",
    "/docs/recording/": "record runs to tapes and replay them offline",
    "/docs/verification/": "Lean 4 ownership soundness, Veil unbounded Fleet fencing, 19 TLA+ models, mutants and live trace validation",
    "/docs/benchmarks/": "dated, reproducible benchmarks against Rust and Go across Structures, AWFY, Store, Place density and Checkboxes",
}


def rewrite_links(text: str, fn) -> str:
    """Apply `fn` to every Markdown link target outside fenced code and code spans."""
    out: list[str] = []
    fence = ""
    for line in text.splitlines(keepends=True):
        if fm := FENCE_RE.match(line):
            mark = fm.group(1)
            if not fence:
                fence = mark
            elif mark[0] == fence[0] and len(mark) >= len(fence) and not line.strip()[len(mark):].strip():
                fence = ""
            out.append(line)
            continue
        if fence:
            out.append(line)
            continue
        if rd := REF_DEF_RE.match(line.rstrip("\n")):
            out.append(rd.group(1) + fn(rd.group(2)) + rd.group(3) + ("\n" if line.endswith("\n") else ""))
            continue
        parts = CODE_SPAN_RE.split(render_cli_status(line))
        for i in range(0, len(parts), 2):
            parts[i] = LINK_RE.sub(lambda m: m.group(1) + fn(m.group(2)) + m.group(3), parts[i])
        out.append("".join(parts))
    return "".join(out)


def stamp_release_banner(doc: str, banner: str) -> str:
    lines = doc.splitlines(keepends=True)
    if lines and lines[0].startswith("# "):
        return lines[0] + "\n" + banner + "\n" + "".join(lines[1:])
    return banner + "\n\n" + doc


def alternate_text(man: Manifest, route: Route, install_sh: str, matrix: dict) -> str:
    text = man.texts[route.route]
    if route.origin == "site":
        text = expand_site_source(text, install_sh, man.ref)
        text = text.replace("\n@installer\n", f"\nRead it at {ORIGIN}/install.sh.\n")
        text = text.replace("\n@install-matrix\n", "\n" + install_matrix.markdown(matrix))
        text = re.sub(
            r'^@diagram\(([a-z0-9-]+)(?:\s+"([^"]*)")?\)\s*$',
            lambda m: f"![{m.group(2) or m.group(1)}]({ORIGIN}/diagrams/{m.group(1)}.svg)",
            text,
            flags=re.M,
        )
        return rewrite_links(text, lambda h: resolve_doc_link(man, route.source, h, absolute=True, origin="site"))
    text = rewrite_links(text, lambda h: resolve_doc_link(man, route.source, h, absolute=True))
    if man.ref != "main":
        text = stamp_release_banner(text, release_banner(man.ref))
    return text


def alt_file(alt: str) -> str:
    return alt.lstrip("/")


def llms_header(man: Manifest, content: site_data.Content) -> str:
    ref = man.ref
    place_tag = ref if ref != "main" else qualified_tag()
    tag_note = (
        f"Published web docs align with release `{ref}`."
        if ref != "main"
        else "Repository docs track `main`."
    )
    gallery_titles = ", ".join(e.meta["title"] for e in content.entries)
    page_lines = "\n".join(
        f"  - [{p.title}]({ORIGIN}/gallery/{p.slug}/): {p.description}" for p in site_data.PAGES
    )
    guide_lines = "\n".join(
        f"- [{r.label}]({ORIGIN}{r.alt}): {GUIDE_NOTES[r.route]}"
        for r in man.of_kind("guide")
        if r.route in GUIDE_NOTES
    )
    blog_lines = "\n".join(
        f"- [{p.meta['title']}]({ORIGIN}/blog/{p.slug}.md): {p.meta['lede']}" for p in content.posts
    )
    tags = sorted((d.name for d in EDITIONS.iterdir() if d.is_dir()), key=tag_key, reverse=True) if EDITIONS.is_dir() else []
    edition_lines = "".join(
        f"\n- [{tag}]({ORIGIN}/docs/{tag}/llms.txt): pages at `{ORIGIN}/docs/{tag}/<page>/`, Markdown at "
        f"`{ORIGIN}/docs/{tag}/<page>.md`, search data at `{ORIGIN}/docs/{tag}/search.json`"
        for tag in tags
    )
    return f"""# Hirsel

> Good fences make fast systems.

Hirsel unifies the language, database, actor runtime, deterministic simulator and deployment fleet under one compiler and one capability model. It compiles fast, runs at Rust-class speed and frees memory without a garbage collector. A Place keeps durable tables, typed endpoints, live queries, scheduled jobs and authority checks in one program.

Store runs locally on a directory or directly against an S3-compatible bucket with Tiered hot/cold packs, point-in-time restore, projectors and exact-version forks. Deterministic replay applies to the same build with the same inputs and limits. Native Foreign code and runs ended by a run stop fall outside that guarantee.

**Authority rule:** Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version. Use `hirsel explain RULE` for any diagnostic rule ID and `hirsel inspect --core --interface` / `hirsel inspect --std --interface` for exact function signatures. {tag_note}

## Quick start

Use `{place_tag}` for this Place example. In the [install selector]({ORIGIN}/docs/install/), choose a Linux x86-64 or ARM64 Homebrew or tarball command for that version.

```sh
hirsel new app --place
cd app
hirsel test
hirsel dev
```

Open the loopback sign-in link printed by `hirsel dev` and save a note.

## Docs

- [Primer]({ORIGIN}/primer.md): the whole language on one page: syntax, ownership, capabilities, budgets and the CLI loop
- [Cookbook]({ORIGIN}/cookbook.md): tested task-shaped recipes (CLI, files, HTTP router, Store, tasks/units, `sim` testing & laws, `Inline`/`Simd`)
- [Standard library index]({ORIGIN}/api-index.md): every `std` module and its operations; each module's contract is at `{ORIGIN}/docs/std/<module>.md`
- [Specification]({ORIGIN}/docs/spec.md): normative chapters for syntax, ownership, memory, budgets, capabilities, CLI, packages and protocols; each chapter is at `{ORIGIN}/docs/spec/<chapter>.md`
- [Package registry](https://pkg.hirsel.ai): preview registry for signed Hirsel libraries and their declared authority
- [Gallery]({ORIGIN}/gallery/): systems built in Hirsel ({gallery_titles})
{page_lines}
- [Blog]({ORIGIN}/blog/): notes on Hirsel's language, compiler, runtime, and the systems built with it; every post has a Markdown alternate (listed below)
- [Full agent bundle (llms-full.txt)]({ORIGIN}/llms-full.txt): single-file bundle containing intro, primer, cookbook, std API index, and agent skill
- [Agent skill (SKILL.md)]({GITHUB}blob/{ref}/skills/hirsel/SKILL.md): iterative check/explain/inspect workflow for coding agents
- [Install script]({ORIGIN}/install.sh): hosted `{bootstrap_tag()}` installer for standalone projects on Linux x86-64 and macOS 26+ on Apple Silicon

## Versions

Every docs page URL also answers `Accept: text/markdown` with its Markdown alternate. Each release's docs stay unchanged at `/docs/<tag>/`, with their own `llms.txt`, `llms-full.txt` and `search.json`; `{ORIGIN}/docs/editions.json` lists them.{edition_lines}

## Guides

{guide_lines}

## Blog

{blog_lines}
"""


def readme_catalog(readme_text: str, ref: str) -> str:
    """Read the package catalog from the README at the selected ref."""
    start_marker = "\n## What's included\n"
    end_marker = "\n## For agents\n"
    if start_marker not in readme_text:
        start_marker = "\n## Core and toolchain packages\n"
        end_marker = "\n## License\n"
    if start_marker not in readme_text:
        raise ValueError(f"README.md at {ref!r} has no package catalog heading")
    start = readme_text.index(start_marker)
    end = readme_text.index(end_marker, start)

    def github(target: str) -> str:
        if "://" in target or target.startswith("#"):
            return target
        kind = "tree" if target.split("#", 1)[0].endswith("/") else "blob"
        return f"{GITHUB}{kind}/{ref}/{target}"

    return rewrite_links(readme_text[start:end], github)


def sitemap_entries(man: Manifest, lastmod: str, content: site_data.Content) -> list[tuple[str, str, str, str]]:
    """(loc, changefreq, priority, lastmod) for every public page and agent document."""
    entries = [(f"{ORIGIN}/", "weekly", "1.0", lastmod)]
    for r in man.routes:
        priority = "0.95" if r.route == "/docs/" else "0.85" if r.kind in ("guide", "site") or r.route in ("/docs/std/", "/docs/spec/") else "0.6"
        entries.append((f"{ORIGIN}{r.route}", "weekly", priority, lastmod))
    for g in man.group_routes():
        entries.append((f"{ORIGIN}{g}", "weekly", "0.5", lastmod))
    for r in man.alternates():
        entries.append((f"{ORIGIN}{r.alt}", "weekly", "0.4", lastmod))
    for name in ("llms.txt", "llms-full.txt", "install.sh"):
        entries.append((f"{ORIGIN}/{name}", "weekly", "0.5", lastmod))
    if content.posts:
        newest = max(p.updated for p in content.posts).isoformat()
        entries.append((f"{ORIGIN}/blog/", "weekly", "0.8", newest))
        for post in content.posts:
            entries.append((f"{ORIGIN}/blog/{post.slug}/", "monthly", "0.7", post.updated.isoformat()))
            entries.append((f"{ORIGIN}/blog/{post.slug}.md", "monthly", "0.4", post.updated.isoformat()))
    gallery_date = max((p.updated for p in content.posts if p.meta.get("gallery")), default=None)
    entries.append((f"{ORIGIN}/gallery/", "weekly", "0.9", gallery_date.isoformat() if gallery_date else lastmod))
    for page in site_data.PAGES:
        entries.append((f"{ORIGIN}/gallery/{page.slug}/", "monthly", "0.8", lastmod))
    entries.append((f"{ORIGIN}/releases/", "daily", "0.7", lastmod))
    return entries


def render_sitemap(entries: list[tuple[str, str, str, str]]) -> bytes:
    rows = [
        "  <url>\n"
        f"    <loc>{loc}</loc>\n"
        f"    <lastmod>{date}</lastmod>\n"
        f"    <changefreq>{freq}</changefreq>\n"
        f"    <priority>{priority}</priority>\n"
        "  </url>"
        for loc, freq, priority, date in entries
    ]
    body = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(rows)
        + "\n</urlset>\n"
    )
    return body.encode("utf-8")


def ref_date(ref: str) -> str:
    """The committer date of ref (HEAD for main), so the sitemap changes only with the docs."""
    root = site_routes.hirsel_root()
    proc = subprocess.run(
        ["git", "log", "-1", "--format=%cs", "HEAD" if ref == "main" else ref],
        cwd=root, capture_output=True, text=True,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        raise ValueError(f"git ref {ref!r} has no commit date in {root}")
    return proc.stdout.strip()


def build_site_docs(ref: str, lastmod: str, install_sh: str, matrix: dict) -> tuple[dict[str, bytes], Manifest]:
    man = site_routes.manifest(ref)
    skill = site_routes.read_source(ref, "skills/hirsel/SKILL.md")
    if skill is None:
        raise ValueError(f"git ref {ref!r} has no skills/hirsel/SKILL.md")
    readme = site_routes.read_source(ref, "README.md")
    if readme is None:
        raise ValueError(f"git ref {ref!r} has no README.md")

    docs: dict[str, bytes] = {}
    for r in man.alternates():
        docs[alt_file(r.alt)] = alternate_text(man, r, install_sh, matrix).encode("utf-8")

    content = site_data.load_or_exit()
    llms = llms_header(man, content) + readme_catalog(readme, ref)
    bundle = [llms.rstrip()] + [docs[name].decode("utf-8").rstrip() for name in ("primer.md", "cookbook.md", "api-index.md")]
    llms_full = (
        "\n\n---\n\n".join(bundle)
        + "\n\n---\n\n# Agent Skill (skills/hirsel/SKILL.md)\n\n"
        + skill.strip()
        + "\n"
    )
    docs["llms.txt"] = llms.encode("utf-8")
    docs["llms-full.txt"] = llms_full.encode("utf-8")
    docs["sitemap.xml"] = render_sitemap(sitemap_entries(man, lastmod, content))
    return docs, man, alternate_rules(man, content)


def alternate_rules(man: Manifest, content: site_data.Content) -> str:
    """One `_headers` rule per page that has a Markdown alternate, docs and blog posts alike.
    html@2 has no `rel="alternate"` link element, so the alternate travels as a Link header."""
    pairs = [(r.route, r.alt) for r in man.alternates()]
    pairs += [(f"/blog/{p.slug}/", f"/blog/{p.slug}.md") for p in content.posts]
    return "".join(f'\n{page}\n  Link: <{alt}>; rel="alternate"; type="text/markdown"\n' for page, alt in pairs)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", required=True, help="a release tag, or main for the working tree")
    parser.add_argument("--out-dir", type=pathlib.Path, metavar="DIR", required=True)
    parser.add_argument("--install-matrix", type=pathlib.Path, metavar="JSON", required=True)
    parser.add_argument("--lastmod", help="sitemap date; default: the commit date of --ref")
    return parser.parse_args(argv)


def main() -> int:
    args = parse_args(sys.argv[1:])
    install = args.out_dir / "install.sh"
    if not install.is_file():
        sys.stderr.write(f"site_sync: {install} is missing; copy the release installer first\n")
        return 1
    try:
        matrix = json.loads(args.install_matrix.read_text(encoding="utf-8"))
        docs, man, rules = build_site_docs(args.ref, args.lastmod or ref_date(args.ref),
                                           install.read_text(encoding="utf-8"), matrix)
    except (ValueError, OSError) as error:
        sys.stderr.write(str(error) + "\n")
        return 1
    for r in man.pending:
        print(f"pending: {r.source} -> {r.route}", file=sys.stderr)
    for name, data in docs.items():
        dest = args.out_dir / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    with (args.out_dir / "_headers").open("a", encoding="utf-8") as headers:
        headers.write(rules)
    return 0


if __name__ == "__main__":
    sys.exit(main())
