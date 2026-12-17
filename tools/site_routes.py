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
    Route("/docs/tasks/", "docs/index.md", "/docs/tasks.md", "Start", 1, False, "guide", "Task map"),
    Route("/why/", "docs/WHY.md", "/docs/why.md", "Start", 2, False, "guide", "Why Hirsel"),
    Route("/docs/status/", "docs/STATUS.md", "/docs/status.md", "Start", 3, False, "guide", "Status"),
    Route("/docs/install/", "content/docs/install.md", "/docs/install.md", "Start", 4, True, "guide", "Install", "site"),
    Route("/docs/quickstart/", "docs/FIRST-DAY.md", "/docs/quickstart.md", "Start", 5, False, "guide", "Quickstart"),
    Route("/docs/with-agents/", "docs/WITH-AGENTS.md", "/docs/with-agents.md", "Start", 6, False, "guide", "With your agent"),
    Route("/docs/editors/", "docs/EDITORS.md", "/docs/editors.md", "Start", 7, False, "guide", "Editors"),
    Route("/docs/faq/", "docs/FAQ.md", "/docs/faq.md", "Start", 8, False, "guide", "FAQ"),
    Route("/docs/language/", "docs/PRIMER.md", "/primer.md", "Build", 10, True, "guide", "Language"),
    Route("/docs/cookbook/", "docs/COOKBOOK.md", "/cookbook.md", "Build", 11, True, "guide", "Cookbook"),
    Route("/docs/places/", "docs/PLACES.md", "/docs/places.md", "Build", 12, False, "guide", "Places"),
    Route("/docs/place-store/", "docs/place-store.md", "/docs/place-store.md", "Build", 13, True, "guide", "Place Store"),
    Route("/docs/fleet-and-scaling/", "docs/fleet-and-scaling.md", "/docs/fleet-and-scaling.md", "Build", 14, True, "guide", "Fleet and scaling"),
    Route("/docs/deploy/", "docs/DEPLOY.md", "/docs/deploy.md", "Build", 15, False, "guide", "Deploy"),
    Route("/docs/packages/", "docs/packages.md", "/docs/packages.md", "Build", 16, True, "guide", "Packages"),
    Route("/docs/foreign/", "docs/foreign.md", "/docs/foreign.md", "Build", 17, True, "guide", "Foreign code"),
    Route("/docs/examples/", "docs/examples.md", "/docs/examples.md", "Build", 18, True, "guide", "Examples"),
    Route("/docs/porting-from-rust/", "docs/PORTING-FROM-RUST.md", "/docs/porting-from-rust.md", "Build", 19, False, "guide", "Porting from Rust"),
    Route("/docs/building/", "docs/building.md", "/docs/building.md", "Tools", 20, True, "guide", "Building and running"),
    Route("/docs/testing-and-simulation/", "docs/testing-and-simulation.md", "/docs/testing-and-simulation.md", "Tools", 21, True, "guide", "Testing and simulation"),
    Route("/docs/recording/", "docs/recording.md", "/docs/recording.md", "Tools", 22, True, "guide", "Recording and replay"),
    Route("/docs/profiler/", "content/docs/profiler.md", "/docs/profiler.md", "Tools", 23, True, "guide", "Profiler", "site"),
    Route("/docs/verification/", "content/docs/verification.md", "/docs/verification.md", "Tools", 24, True, "guide", "Verification", "site"),
    Route("/docs/benchmarks/", "content/docs/benchmarks.md", "/docs/benchmarks.md", "Tools", 25, True, "guide", "Benchmarks", "site"),
    Route("/docs/remote-build-runner/", "docs/remote-build-runner.md", "/docs/remote-build-runner.md", "Tools", 26, False, "guide", "Remote build runner"),
    Route("/docs/store-recovery/", "docs/ops/store-recovery-runbook.md", "/docs/store-recovery.md", "Tools", 27, False, "guide", "Store recovery"),
    Route("/docs/std/", STD_INDEX, "/api-index.md", "Reference", 30, True, "std", "Standard library"),
    Route("/docs/std/capabilities/", "core/std/CAPABILITIES.md", "/docs/std/capabilities.md", "Reference", 31, True, "guide", "Capability map"),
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
        f"> Documentation for Hirsel `{ref}`. Use your installed "
        "toolchain for its exact language rules."
    )


def guide_release_tag(ref: str | None) -> str:
    """The release a site guide's "requires" lines name: the ref's own tag, or the qualified tag on main."""
    return ref if ref and ref != "main" else qualified_tag()


def expand_site_source(text: str, install_sh: str, ref: str | None, prose: dict[str, str]) -> str:
    """Fill the release-dependent values of a site-authored guide (content/docs/*.md).

    `prose` holds the install selector's sentences (install_matrix.prose), so the guide never says
    a route works while the selector disables it.
    """
    quiesced = " --quiesced" if "\n# bootstrap_tag=" in install_sh else ""
    out = (text.replace("{{bootstrap_tag}}", bootstrap_tag())
           .replace("{{release_tag}}", guide_release_tag(ref))
           .replace("{{bootstrap_install}}", bootstrap_install_command())
           .replace("{{uninstall_flags}}", quiesced))
    for key, value in prose.items():
        out = out.replace("{{" + key + "}}", value)
    if left := re.findall(r"\{\{[a-z_]+\}\}", out):
        raise SystemExit(f"site_routes: unfilled guide placeholder(s) {sorted(set(left))}")
    return out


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
        if g.route == "/docs/tasks/" and not (text or "").startswith("# Hirsel task map"):
            # Earlier refs use docs/index.md as a directory listing.
            m.pending.append(g)
            continue
        if text is None:
            if g.required:
                raise ValueError(f"required docs source {g.source} is missing at {ref}")
            m.pending.append(g)
            continue
        m.routes.append(g)
        m.texts[g.route] = text

    # Std modules: one route per API-INDEX.md row (table and related contracts). Every row
    # needs its api/ file and every public contract needs a row.
    index_md = m.texts["/docs/std/"]
    m.std = std_rows(index_md)
    names = [r.name for r in m.std]
    if len(set(names)) != len(names):
        raise ValueError(f"{STD_INDEX} at {ref} lists a module twice")
    files = {f[:-3] for f in list_dir(ref, "core/std/api") if f.endswith(".md")}
    for sub in sorted({n.split("/", 1)[0] for n in names if "/" in n}):
        files |= {f"{sub}/{f[:-3]}" for f in list_dir(ref, f"core/std/api/{sub}") if f.endswith(".md")}
    # The compiler excludes these package-private modules from its public operation index.
    internal = {"json/budget", "json/glyphs", "sim/control", "zstd_encode"}
    missing, unlisted = sorted(set(names) - files), sorted(files - set(names) - internal)
    if missing or unlisted:
        raise ValueError(f"std contracts at {ref}: rows without a file {missing}, files without a row {unlisted}")
    order = 31
    for name in sorted(names):
        src = f"core/std/api/{name}.md"
        r = Route(f"/docs/std/{name}/", src, f"/docs/std/{name}.md", "Reference", order, True, "std", name)
        m.routes.append(r)
        m.texts[r.route] = read_source(ref, src) or ""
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
        m.texts[r.route] = text
        m.spec_titles[r.route] = r.label
    m.index()
    if route := m.by_source("docs/index.md"):
        m.texts[route.route] = link_task_ids(m)
    return m


def link_task_ids(man: Manifest) -> str:
    """Keep the CLI IDs copyable and link them in both web and Markdown output."""
    sources = {Path(r.source).stem.lower(): r.source for r in man.of_kind("guide") if r.origin == "hirsel"}
    sources.update({
        "std-api": STD_OVERVIEW,
        "debug-bundle": "docs/debug-bundle.md",
        "coverage": "docs/coverage.md",
        "store-spec": "core/programs/store/STORE-SPEC.md",
        "runner-spec": "core/programs/runner/RUNNER-SPEC.md",
    })

    def link(match: re.Match) -> str:
        kind, name, fragment = match.groups()
        source = f"docs/spec/{name}.md" if kind == "spec" else sources.get(name)
        if not source:
            raise ValueError(f"No source for task map ID {match[0]}")
        # The CLI turns the dot in the section number into a dash. GitHub drops it.
        if fragment == "#12-6-claimed-work":
            fragment = "#126-claimed-work"
        return f"[{match[0]}]({posixpath.relpath(source, 'docs')}{fragment or ''})"

    return re.sub(r"`(guide|spec)/([a-z0-9-]+)(#[a-z0-9-]+)?`", link, man.texts["/docs/tasks/"])



# ---- One link resolver ------------------------------------------------------------------------

def github_url(ref: str, path: str, frag: str = "") -> str:
    is_dir = path.endswith("/")
    if not is_dir and "." not in posixpath.basename(path):
        try:
            is_dir = (hirsel_root() / path).is_dir()
        except Exception:
            is_dir = False
    kind = "tree" if is_dir else "blob"
    return f"{GITHUB_REPO}/{kind}/{ref}/{path}{frag}"


FRAGMENT_ALIASES = {
    "#deterministic-simulation-stdsim": "#deterministic-simulation-hirsel-test---sim-stdsim",
    "#the-dev-supervisor": "#the-dev-loop",
    "#pack-14-typed-loader-and-code-slots": "#pack-14-loading-and-calling-an-entry",
    "#pack-15-resident-switch": "#pack-15-the-typed-export-adapter",
    "#flt-4-placement-and-drain": "#flt-4-scoped-takeover-barrier-membership-routing-and-drain",
    "#flt-6-place-data-transport": "#flt-6-code-trust-revocation-clearance-transport-and-bucket-boundaries",
    "#net-16-udp-groups": "#net-16-udp-sockets-and-batches",
    "#cap-7-monotonic-narrowing": "#cap-7-attenuation",
}


def resolve_doc_link(man: Manifest, source_path: str, href: str, *, absolute: bool = False,
                     origin: str = "hirsel") -> str:
    """Resolve `href` as written in `source_path` (a repo path).

    A link to a manifest source becomes that route (HTML pages) or that route's Markdown
    alternate as an absolute URL (alternates, `absolute=True`), keeping the fragment. Other
    relative links go to the GitHub source at the manifest's ref. Absolute and external URLs
    pass through, except hirsel.ai alternates and GitHub links to manifest sources, which
    resolve like relative links.
    """
    if not href:
        return href
    if href.startswith("#"):
        return FRAGMENT_ALIASES.get(href, href)
    base, hash_sep, frag_text = href.partition("#")
    frag = FRAGMENT_ALIASES.get(f"#{frag_text}", f"#{frag_text}") if hash_sep else ""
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
