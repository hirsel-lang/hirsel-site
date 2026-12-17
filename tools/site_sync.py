#!/usr/bin/env python3
"""Emit the agent-facing documents into a built site directory.

Writes the Markdown alternate of every docs route in tools/site_routes.py (for example
/primer.md, /cookbook.md, /api-index.md, /docs/places.md, /docs/std/http.md and
/docs/spec/ownership.md), plus llms.txt, llms-full.txt and sitemap.xml, into --out-dir.
Hirsel sources come from the checkout named by HIRSEL_REPO, read at --ref (git for a release
tag, the working tree for main). Site-authored guides come from content/docs/. The gallery and
blog rows of sitemap.xml come from this repository's content/ and the gallery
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
import site_profiler
import site_routes
from site_checks import render_cli_status
from site_routes import ORIGIN, Manifest, Route, expand_site_source, guide_release_tag, release_banner, resolve_doc_link

FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
LINK_RE = re.compile(r"(\]\()([^)\s]+)(\))")
REF_DEF_RE = re.compile(r"^(\s*\[[^\]^]+\]:\s+)(\S+)(.*)$")
CODE_SPAN_RE = re.compile(r"(`+[^`]*`+)")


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
        text = expand_site_source(text, install_sh, man.ref, install_matrix.prose(matrix, guide_release_tag(man.ref)))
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
    text = site_data.insert_route_plate_markdown(route.route, text, ORIGIN)
    if man.ref != "main":
        text = stamp_release_banner(text, release_banner(man.ref))
    return text


def alt_file(alt: str) -> str:
    return alt.lstrip("/")


def llms_header(man: Manifest) -> str:
    guide_paths = {
        "/why/", "/docs/status/", "/docs/install/", "/docs/quickstart/", "/docs/with-agents/",
        "/docs/editors/", "/docs/faq/", "/docs/language/", "/docs/cookbook/", "/docs/places/",
        "/docs/place-store/", "/docs/fleet-and-scaling/", "/docs/deploy/", "/docs/packages/",
        "/docs/foreign/", "/docs/examples/", "/docs/porting-from-rust/", "/docs/building/",
        "/docs/testing-and-simulation/", "/docs/recording/", "/docs/profiler/",
        "/docs/verification/", "/docs/benchmarks/", "/docs/remote-build-runner/",
        "/docs/store-recovery/", "/docs/std/", "/docs/spec/",
    }
    guides = "\n".join(f"- [{r.label}]({ORIGIN}{r.alt})" for r in man.routes if r.route in guide_paths)
    return f"""# Hirsel

A Place serves typed calls and live queries over durable Store transactions. These web docs track `{man.ref}`.

## Match the docs to your toolchain

| Toolchain | Lookup |
| --- | --- |
| Before v0.5.0-pre | Use `hirsel explain OWN-7` for a diagnostic and `hirsel inspect --std --interface` for installed signatures. |
| v0.5.0-pre | Search the signed offline docs with `hirsel docs search ownership`. Read the installed language rules with `hirsel docs show guide/primer`. |
| v0.5.1-pre and later | Also search built-ins, locked dependencies and the registry with `hirsel search jwt` (`--local` offline), and read cards with `hirsel info std.jwt` or `hirsel info hirsel.ai/decimal@1`. |

## Look up a package

Read the [live registry catalog](https://pkg.hirsel.ai/llms.txt) or its [JSON index](https://pkg.hirsel.ai/index.json). A [package card](https://pkg.hirsel.ai/p/hirsel.ai/decimal@1/metadata.json) lists checked exports and authority. Connect an MCP client to the [registry server](https://pkg.hirsel.ai/mcp) for programmatic discovery.

## Guides and references

{guides}

Docs pages serve Markdown with `Accept: text/markdown`. The [full bundle]({ORIGIN}/llms-full.txt) includes the primer and working examples. See [frozen editions]({ORIGIN}/docs/editions.json) for historical releases.

The [capability map]({ORIGIN}/docs/std/capabilities.md) follows.
"""


def quick_reference(man: Manifest, docs: dict[str, bytes]) -> str:
    """Extract short, complete sections from the same guides the site publishes."""
    excerpts = []
    for route, heading in (
        ("/docs/places/", "# Places in ten minutes"),
        ("/docs/place-store/", "## Transactions, isolation and boundaries"),
        ("/docs/testing-and-simulation/", "## Unit and Place tests (`hirsel test`)"),
        ("/docs/quickstart/", "## Run an application"),
    ):
        page = man.get(route)
        lines = docs[alt_file(page.alt)].decode().splitlines()
        try:
            start = lines.index(heading)
        except ValueError:
            raise ValueError(f"{page.source}: missing bundle heading {heading!r}") from None
        section = [heading]
        fence = ""
        for line in lines[start + 1:]:
            if mark := FENCE_RE.match(line):
                if not fence:
                    fence = mark[1]
                elif line.strip().startswith(fence) and not line.strip().strip(fence[0]):
                    fence = ""
            if not fence and re.match(r"^#{1,6} ", line):
                break
            section.append(line)
        excerpt = "\n".join(section).rstrip()
        excerpts.append(f"{excerpt}\n\n[{page.label}]({ORIGIN}{page.alt})")
    return "\n\n".join(excerpts)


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
    entries.append((f"{ORIGIN}{site_profiler.ROUTE}", "monthly", "0.5", lastmod))
    entries.append((f"{ORIGIN}/tour/", "monthly", "0.85", lastmod))
    for ch in json.loads(site_data.CURRICULUM.read_text(encoding="utf-8"))["chapters"]:
        entries.append((f"{ORIGIN}/tour/{ch['id']}/", "monthly", "0.7", lastmod))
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


def build_site_docs(ref: str, lastmod: str, install_sh: str, matrix: dict) -> tuple[dict[str, bytes], Manifest, str]:
    man = site_routes.manifest(ref)
    docs: dict[str, bytes] = {}
    for r in man.alternates():
        docs[alt_file(r.alt)] = alternate_text(man, r, install_sh, matrix).encode("utf-8")

    content = site_data.load_or_exit()
    llms = llms_header(man) + "\n" + docs["docs/std/capabilities.md"].decode()
    bundle = [llms.rstrip(), docs["primer.md"].decode().rstrip(), quick_reference(man, docs)]
    llms_full = "\n\n---\n\n".join(bundle) + "\n"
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
