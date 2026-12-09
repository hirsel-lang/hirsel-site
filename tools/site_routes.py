"""The docs route manifest: every /docs/ route, its source, its Markdown alternate and its
sidebar slot, listed once.

Pages, the sidebar, the pager, the Markdown alternates, sitemap.xml, llms.txt, the search
index and the build checks all read `manifest(ref)`. Hirsel sources are read at `ref` (a
release tag through git, or the checkout's working tree for `main`); site-authored sources
(`content/docs/*.md`) are read from this repository.

A route whose source is missing at `ref` is dropped when `required=False` (it is listed in
`Manifest.pending`) and fails the build when `required=True`.
"""

from __future__ import annotations

import json
import posixpath
import re
import subprocess
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

from site_paths import SITE_REPO

ORIGIN = "https://hirsel.ai"
GITHUB_REPO = "https://github.com/hirsel-lang/hirsel"

STD_INDEX = "core/std/API-INDEX.md"
STD_OVERVIEW = "core/std/API.md"
SPEC_INDEX = "docs/spec/index.md"
STD_PACKAGE = "core/std/hirsel.hcfg"

STD_SOURCE_RE = re.compile(r'\("([^"]+\.hirsel)",\s*"([a-z0-9_.]+)"\)')
STD_ROW_RE = re.compile(r"^\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|\s*(yes|)\s*\|\s*(\d+)\s*\|\s*(.*?)\s*\|$")
STD_RELATED_RE = re.compile(r"^-\s*\[([^\]]+)\]\(([^)]+)\)$")
SPEC_LINK_RE = re.compile(r"\]\(([a-z0-9_-]+\.md)(?:#[^)]*)?\)")
SCHEME_RE = re.compile(r"^[a-z][a-z0-9+.-]*:", re.I)
GITHUB_FILE_RE = re.compile(r"^https://github\.com/hirsel-lang/hirsel/(?:blob|tree)/[^/]+/([^#?]+)(#.*)?$")


@dataclass(frozen=True)
class Route:
    route: str  # "/docs/places/"
    source: str  # repo path of the source; "" for a generated page
    alt: str  # Markdown alternate URL path, "" when the page has none
    group: str  # sidebar group: Start | Build | Tools | Reference
    order: int
    required: bool
    kind: str  # guide | std | spec | site
    label: str  # sidebar and pager label
    origin: str = "hirsel"  # hirsel | site (content/docs in this repository)

    @property
    def slug(self) -> str:
        """The last path segment, or "docs" for the hub; std modules keep their nesting."""
        if self.route == "/docs/":
            return "docs"
        if self.kind == "std" and self.route.startswith("/docs/std/") and self.route != "/docs/std/":
            return self.route[len("/docs/std/") : -1]
        return self.route.rstrip("/").rsplit("/", 1)[-1]


# Guides and section indexes in sidebar order. Std modules and spec chapters are added from
# their index files at the ref. `required=False` rows are Compiler guides that the pinned
# release may not carry yet; flip them in the change that bumps the pin.
GUIDES: tuple[Route, ...] = (
    Route("/docs/", "", "", "Start", 0, True, "site", "Overview", "site"),
    Route("/docs/why/", "docs/WHY.md", "/docs/why.md", "Start", 1, False, "guide", "Why Hirsel"),
    Route("/docs/status/", "docs/STATUS.md", "/docs/status.md", "Start", 2, False, "guide", "Status"),
    Route("/docs/install/", "content/docs/install.md", "/docs/install.md", "Start", 3, True, "guide", "Install", "site"),
    Route("/docs/quickstart/", "docs/FIRST-DAY.md", "/docs/quickstart.md", "Start", 4, False, "guide", "Quickstart"),
    Route("/docs/editors/", "docs/EDITORS.md", "/docs/editors.md", "Start", 5, False, "guide", "Editors"),
    Route("/docs/faq/", "docs/FAQ.md", "/docs/faq.md", "Start", 6, False, "guide", "FAQ"),
    Route("/docs/language/", "docs/PRIMER.md", "/primer.md", "Build", 10, True, "guide", "Language"),
    Route("/docs/cookbook/", "docs/COOKBOOK.md", "/cookbook.md", "Build", 11, True, "guide", "Cookbook"),
    Route("/docs/places/", "docs/PLACES.md", "/docs/places.md", "Build", 12, False, "guide", "Places"),
    Route("/docs/place-store/", "content/docs/place-store.md", "/docs/place-store.md", "Build", 13, True, "guide", "Place Store", "site"),
    Route("/docs/fleet-and-scaling/", "content/docs/fleet-and-scaling.md", "/docs/fleet-and-scaling.md", "Build", 14, True, "guide", "Fleet and scaling", "site"),
    Route("/docs/deploy/", "docs/DEPLOY.md", "/docs/deploy.md", "Build", 15, False, "guide", "Deploy"),
    Route("/docs/packages/", "content/docs/packages.md", "/docs/packages.md", "Build", 16, True, "guide", "Packages", "site"),
    Route("/docs/foreign/", "content/docs/foreign.md", "/docs/foreign.md", "Build", 17, True, "guide", "Foreign code", "site"),
    Route("/docs/examples/", "docs/examples.md", "/docs/examples.md", "Build", 18, True, "guide", "Examples"),
    Route("/docs/building/", "docs/building.md", "/docs/building.md", "Tools", 20, True, "guide", "Building and running"),
    Route("/docs/testing-and-simulation/", "content/docs/testing-and-simulation.md", "/docs/testing-and-simulation.md", "Tools", 21, True, "guide", "Testing and simulation", "site"),
    Route("/docs/recording/", "docs/recording.md", "/docs/recording.md", "Tools", 22, True, "guide", "Recording and replay"),
    Route("/docs/verification/", "content/docs/verification.md", "/docs/verification.md", "Tools", 23, True, "guide", "Verification", "site"),
    Route("/docs/benchmarks/", "content/docs/benchmarks.md", "/docs/benchmarks.md", "Tools", 24, True, "guide", "Benchmarks", "site"),
    Route("/docs/std/", STD_INDEX, "/api-index.md", "Reference", 30, True, "std", "Standard library"),
    Route("/docs/spec/", SPEC_INDEX, "/docs/spec.md", "Reference", 40, True, "spec", "Specification"),
)

GROUPS = ("Start", "Build", "Tools", "Reference")

# Sources rendered inside another route's page: API.md's prose sections sit under the std
# index table, so `API.md#output-buffers` lands on `/docs/std/#output-buffers`. Alternates
# link these to GitHub, since no alternate carries them.
ALIASES = {STD_OVERVIEW: "/docs/std/"}


# ---- Sources at a ref -------------------------------------------------------------------------

def hirsel_root() -> Path:
    from site_paths import HIRSEL

    return HIRSEL


def read_source(ref: str, path: str, origin: str = "hirsel") -> str | None:
    """The text of `path` at `ref`: git for a tag, the working tree for main. Site sources are
    read from this repository's working tree."""
    if origin == "site":
        p = SITE_REPO / path
        return p.read_text(encoding="utf-8") if p.is_file() else None
    root = hirsel_root()
    if ref == "main":
        p = root / path
        return p.read_text(encoding="utf-8") if p.is_file() else None
    proc = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=root, capture_output=True)
    return proc.stdout.decode("utf-8") if proc.returncode == 0 else None


def list_dir(ref: str, directory: str) -> list[str]:
    """File names directly under `directory` at `ref`."""
    root = hirsel_root()
    if ref == "main":
        d = root / directory
        return sorted(p.name for p in d.iterdir() if p.is_file()) if d.is_dir() else []
    proc = subprocess.run(
        ["git", "ls-tree", "--name-only", f"{ref}:{directory}"], cwd=root, capture_output=True, text=True
    )
    if proc.returncode != 0:
        return []
    return sorted(line.strip() for line in proc.stdout.splitlines() if line.strip() and "/" not in line.strip())


# ---- Release-dependent text -------------------------------------------------------------------

def bootstrap_tag() -> str:
    return (SITE_REPO / "releases" / "bootstrap-tag").read_text(encoding="utf-8").strip()


def qualified_tag() -> str:
    record = json.loads((SITE_REPO / "releases" / "qualified.json").read_text(encoding="utf-8"))
    return str(record["tag"]).strip()


def bootstrap_install_command(tag: str | None = None) -> str:
    return f"curl -fsSL {ORIGIN}/install.sh | env HIRSEL_VERSION={tag or bootstrap_tag()} sh"


def release_banner(ref: str) -> str:
    return (
        f"> Documentation for Hirsel `{ref}`. Always run `hirsel explain primer` from your installed "
        "binary as the exact authority for your installed version."
    )


def expand_site_source(text: str, install_sh: str, ref: str | None = None) -> str:
    """Fill the release-dependent values of a site-authored guide (content/docs/*.md)."""
    quiesced = " --quiesced" if "\n# bootstrap_tag=" in install_sh else ""
    release_tag = ref if ref and ref != "main" else qualified_tag()
    return (text.replace("{{bootstrap_tag}}", bootstrap_tag())
            .replace("{{release_tag}}", release_tag)
            .replace("{{bootstrap_install}}", bootstrap_install_command())
            .replace("{{uninstall_flags}}", quiesced))


def _replace_once(text: str, pattern: str, repl: str | Callable[[re.Match[str]], str],
                  route: str, flags: int = 0) -> str:
    out, n = re.subn(pattern, repl, text, count=1, flags=flags)
    if n != 1:
        raise SystemExit(f"site_routes: {route} no longer matches {pattern!r}; update published_doc")
    return out


def _replace_if_present(text: str, pattern: str, repl: str | Callable[[re.Match[str]], str],
                        flags: int = 0) -> str:
    out, _ = re.subn(pattern, repl, text, count=1, flags=flags)
    return out


def published_doc(ref: str, route: str, text: str) -> str:
    """Direct readers of a release tag to the site's verified install steps and guides, point
    older quickstarts at a published registry package (hirsel.ai/json@1 is not published), and
    annotate planned or renamed CLI references when present."""
    if route == "/docs/quickstart/":
        apply = (lambda t, p, r, f=0: _replace_once(t, p, r, route, f)) if ref == "v0.4.4-pre" else _replace_if_present
        text = apply(
            text,
            r"(?<=## Install\n\n)Run the \[installer\].*?(?=\n\n)",
            "Follow the [install guide](/docs/install/) for your platform. Confirm that the CLI is on your PATH.",
        )
        text = apply(
            text,
            r"From `hello`, add the JSON library and review the resulting authority\.",
            "From `hello`, add the decimal library and review the resulting authority.",
        )
        text = apply(text, r"hirsel add hirsel\.ai/json@1\n", "hirsel add hirsel.ai/decimal@1.0.0\n")
        text = _replace_if_present(
            text,
            r"(?=## Publish a library\n)",
            "To share an archive or prepare a closure for guest compilation, follow "
            "[Pack a library offline](/docs/packages/#pack-a-library-offline).\n\n",
        )
        text = apply(
            text,
            r"Press Ctrl-C in the dev terminal to stop it\.",
            "Press Ctrl-C in the dev terminal to stop it. Follow the "
            "[Place Store guide](/docs/place-store/#add-a-recovered-transaction) "
            "to extend the starter.",
        )
        return _replace_if_present(
            text,
            r"The built-in route resolves this package through the preview registry\.",
            "The built-in route resolves this package through the preview registry. An exact version "
            "takes a release before the registry's automatic-selection wait has passed.",
        )
    if route == "/docs/places/":
        return _replace_if_present(
            text,
            r"(?=## Add a Room or a scheduled job\n)",
            "## Extend the Place and its Store\n\n"
            "To add a recovered transaction, serve static files, or read the full Store reference "
            "(durability tickets, direct S3-compatible Bucket Places, indexes, Tiered collections, "
            "projectors, exact-version forks, schema evolution and operator commands), continue to "
            "[Place Store](/docs/place-store/).\n\n",
        )
    if route == "/docs/building/":
        apply = (lambda t, p, r, f=0: _replace_once(t, p, r, route, f)) if ref == "v0.4.4-pre" else _replace_if_present
        return apply(
            text,
            r"(?<=## The installation\n\n)Install the toolchain.*?(?=An installation is a relocatable prefix)",
            "See the [install guide](/docs/install/) for Homebrew and the Linux GitHub archives, and the hosted macOS installer.\n\n",
            re.S,
        )
    if route == "/docs/recording/":
        return _replace_if_present(
            text,
            r"`hirsel debug anchors`(?!<!-- doc-ref:)",
            "`hirsel debug anchors`<!-- doc-ref: planned -->",
        )
    if route == "/docs/std/runner/":
        return _replace_if_present(text, r"`hirsel decide`", "`hirsel op decide`")
    if route == "/docs/spec/cli/":
        return _replace_if_present(
            text,
            r"release-statements\.md#promote-v044-pre-and-later-releases",
            "release-statements.md#promote-tagged-releases",
        )
    if route == "/docs/spec/launch/":
        return _replace_if_present(
            text,
            r"(?m)^\*\*Group directories\.\*\*",
            '<a id="group-directories"></a>\n\n**Group directories.**',
        )
    return text


# ---- Std and spec rows ------------------------------------------------------------------------

@dataclass(frozen=True)
class StdRow:
    name: str  # "json/budget" (the api/ path without .md)
    extends_core: bool
    ops_count: int
    ops: tuple[str, ...]
    related: bool  # listed under "Related module contracts", not in the table


def std_rows(index_md: str) -> list[StdRow]:
    """The API-INDEX.md table rows, then its related contracts, in file order."""
    rows: list[StdRow] = []
    in_related = False
    for line in index_md.splitlines():
        s = line.strip()
        if s.startswith("## Related module contracts"):
            in_related = True
            continue
        if in_related:
            if m := STD_RELATED_RE.match(s):
                rows.append(StdRow(std_name(m.group(2)), False, 0, (), True))
            continue
        if m := STD_ROW_RE.match(s):
            _, href, ext, n, ops = m.groups()
            rows.append(StdRow(
                std_name(href), ext == "yes", int(n), tuple(o.strip() for o in ops.split(",") if o.strip()), False,
            ))
    return rows


def std_name(href: str) -> str:
    path = href.split("#", 1)[0]
    if not (path.startswith("api/") and path.endswith(".md")):
        raise ValueError(f"{STD_INDEX}: module link {href!r} is not api/<module>.md")
    return path[len("api/") : -len(".md")]


def std_sources(ref: str) -> dict[str, list[str]]:
    """Std module name ("json/budget") -> the source files that make it up, from the std
    package's `sources` list. Empty when the package at `ref` predates the list."""
    text = read_source(ref, STD_PACKAGE)
    out: dict[str, list[str]] = {}
    for path, module in STD_SOURCE_RE.findall(text or ""):
        out.setdefault(module.replace(".", "/"), []).append(f"core/std/{path}")
    return out


def std_source_paths(sources: dict[str, list[str]], name: str) -> list[str]:
    """The module's files, its namesake file first; one file per module when unlisted."""
    own = f"core/std/{name}.hirsel"
    listed = sources.get(name, [])
    return [own] + [p for p in listed if p != own] if not listed or own in listed else listed


def spec_order(index_md: str, files: list[str]) -> list[str]:
    """Chapter files in the order docs/spec/index.md links them; unlinked chapters follow."""
    avail = {f for f in files if f.endswith(".md") and f != "index.md"}
    ordered: list[str] = []
    for m in SPEC_LINK_RE.finditer(index_md):
        if m.group(1) in avail and m.group(1) not in ordered:
            ordered.append(m.group(1))
    return ordered + sorted(avail - set(ordered))


def first_heading(md: str, fallback: str) -> str:
    for line in md.splitlines():
        if line.startswith("# "):
            return line[2:].strip()
    return fallback


# ---- The manifest -----------------------------------------------------------------------------

@dataclass
class Manifest:
    ref: str
    routes: list[Route] = field(default_factory=list)  # present routes, sidebar order
    pending: list[Route] = field(default_factory=list)  # optional routes whose source is absent
    texts: dict[str, str] = field(default_factory=dict)  # route -> source text
    std: list[StdRow] = field(default_factory=list)
    std_groups: list[str] = field(default_factory=list)  # generated group pages: "sim"
    spec_titles: dict[str, str] = field(default_factory=dict)  # route -> chapter title

    def __post_init__(self) -> None:
        self._by_source: dict[str, Route] = {}

    def index(self) -> None:
        self._by_source = {r.source: r for r in self.routes if r.source}

    def by_source(self, path: str) -> Route | None:
        return self._by_source.get(path)

    def get(self, route: str) -> Route:
        for r in self.routes:
            if r.route == route:
                return r
        raise KeyError(route)

    def of_kind(self, kind: str) -> list[Route]:
        return [r for r in self.routes if r.kind == kind]

    def alternates(self) -> list[Route]:
        return [r for r in self.routes if r.alt]

    def group_routes(self) -> list[str]:
        return [f"/docs/std/{g}/" for g in self.std_groups]


def manifest(ref: str) -> Manifest:
    m = Manifest(ref=ref)
    for g in GUIDES:
        if not g.source:
            m.routes.append(g)
            continue
        text = read_source(ref, g.source, g.origin)
        if text is None:
            if g.required:
                raise ValueError(f"required docs source {g.source} is missing at {ref}")
            m.pending.append(g)
            continue
        m.routes.append(g)
        m.texts[g.route] = published_doc(ref, g.route, text)

    # Std modules: one route per API-INDEX.md row (table and related contracts). Every row
    # needs its api/ file and every api/ file needs a row.
    index_md = m.texts["/docs/std/"]
    m.std = std_rows(index_md)
    names = [r.name for r in m.std]
    if len(set(names)) != len(names):
        raise ValueError(f"{STD_INDEX} at {ref} lists a module twice")
    files = {f[:-3] for f in list_dir(ref, "core/std/api") if f.endswith(".md")}
    for sub in sorted({n.split("/", 1)[0] for n in names if "/" in n}):
        files |= {f"{sub}/{f[:-3]}" for f in list_dir(ref, f"core/std/api/{sub}") if f.endswith(".md")}
    missing, unlisted = sorted(set(names) - files), sorted(files - set(names))
    if missing or unlisted:
        raise ValueError(f"std contracts at {ref}: rows without a file {missing}, files without a row {unlisted}")
    order = 31
    for name in sorted(names):
        src = f"core/std/api/{name}.md"
        r = Route(f"/docs/std/{name}/", src, f"/docs/std/{name}.md", "Reference", order, True, "std", name)
        m.routes.append(r)
        m.texts[r.route] = published_doc(ref, r.route, read_source(ref, src) or "")
    m.std_groups = sorted({n.split("/", 1)[0] for n in names if "/" in n} - set(names))

    # Spec chapters, in index.md order, after the spec index.
    spec_files = list_dir(ref, "docs/spec")
    for fname in spec_order(m.texts["/docs/spec/"], spec_files):
        src = f"docs/spec/{fname}"
        text = read_source(ref, src) or ""
        stem = fname[:-3]
        r = Route(f"/docs/spec/{stem}/", src, f"/docs/spec/{stem}.md", "Reference", 41, True, "spec",
                  first_heading(text, stem.replace("-", " ").title()))
        m.routes.append(r)
        m.texts[r.route] = published_doc(ref, r.route, text)
        m.spec_titles[r.route] = r.label
    m.index()
    return m


# ---- One link resolver ------------------------------------------------------------------------

def github_url(ref: str, path: str, frag: str = "") -> str:
    kind = "tree" if path.endswith("/") or "." not in posixpath.basename(path) else "blob"
    return f"{GITHUB_REPO}/{kind}/{ref}/{path}{frag}"


def resolve_doc_link(man: Manifest, source_path: str, href: str, *, absolute: bool = False,
                     origin: str = "hirsel") -> str:
    """Resolve `href` as written in `source_path` (a repo path).

    A link to a manifest source becomes that route (HTML pages) or that route's Markdown
    alternate as an absolute URL (alternates, `absolute=True`), keeping the fragment. Other
    relative links go to the GitHub source at the manifest's ref. Absolute and external URLs
    pass through, except hirsel.ai alternates and GitHub links to manifest sources, which
    resolve like relative links.
    """
    if not href or href.startswith("#"):
        return href
    base, hash_sep, frag_text = href.partition("#")
    frag = f"#{frag_text}" if hash_sep else ""
    target: str | None = None
    if gh := GITHUB_FILE_RE.match(href):
        if man.by_source(gh.group(1)) is None:
            return href
        target = gh.group(1)
        frag = gh.group(2) or ""
    elif base.startswith(ORIGIN + "/") or (base.startswith("/") and not base.startswith("//")):
        path = base[len(ORIGIN):] if base.startswith(ORIGIN) else base
        for r in man.routes:
            if (r.alt and path == r.alt) or path == r.route:
                return link_to(r, frag, absolute)
        if absolute:
            return f"{ORIGIN}{path}{frag}"
        return f"{path}{frag}"
    elif SCHEME_RE.match(base) or base.startswith("//"):
        return href
    else:
        if origin == "site":
            return href
        target = posixpath.normpath(posixpath.join(posixpath.dirname(source_path), base))
        if base.endswith("/") and not target.endswith("/"):
            target += "/"
    if target.startswith("../") or target == "..":
        return href
    route = man.by_source(target)
    if route is not None:
        return link_to(route, frag, absolute)
    if target in ALIASES and not absolute:
        return f"{ALIASES[target]}{frag}"
    return github_url(man.ref, target, frag)


def link_to(route: Route, frag: str, absolute: bool) -> str:
    if absolute:
        return f"{ORIGIN}{route.alt or route.route}{frag}"
    return f"{route.route}{frag}"
