#!/usr/bin/env python3
"""Render Hirsel's human-facing HTML documentation pages with Tree-sitter highlighting.

Writes the left-sidebar documentation pages into a built site directory, reading the
primer.md, cookbook.md, api-index.md and install.sh already in it. tools/build_site.py runs
this on every build, so the pages are never committed and never go stale:
  - docs/index.html      One page: architecture, install (with the install.sh source), the
                         language (docs/PRIMER.md), the cookbook (docs/COOKBOOK.md), tooling,
                         and packages and the registry
  - docs/std/index.html  Filterable standard library index (core/std/API-INDEX.md)

Usage: tools/site_docs.py --out-dir DIR [--release-tag TAG]
"""

from __future__ import annotations

import argparse
import html
import re
import tempfile
from pathlib import Path

from site_grammar import ensure_binding, load_grammar
from site_docs_theme import GITHUB_REPO, render_page, render_sidebar
from site_markdown import render_code_card, render_inline, render_markdown, rewrite_human_href, slugify_github
from site_checks import DOCS as DOCS_CHECKS, docs_check, page_check, with_check
from site_spec import build_spec_pages, list_spec_files


STARTER_MAIN = """\
pub fn main() -> Result[(), Exit] {
    Ok(())
}

pub fn twice(n: u64) -> u64 {
    n + n
}"""

STARTER_TESTS = """\
@test
fn test_twice() -> Result[(), ()] {
    if main.twice(21) == 42 {
        Ok(())
    } else {
        Error(())
    }
}"""


PART_IDS = ("architecture", "install", "language", "cookbook", "tooling", "packages")
ARCHITECTURE_TOC = [
    ("collapsed-backend-and-store", "Collapsed backend and store"),
    ("checked-capabilities", "Checked capabilities"),
    ("deterministic-simulation-and-replay", "Deterministic simulation and replay"),
    ("fast-output-and-hard-caps", "Fast output and hard caps"),
]
INSTALL_TOC = [
    ("first-place", "Your first Place"),
    ("first-project", "Your first project"),
    ("options", "Pin a version or uninstall"),
    ("source", "Read the installer"),
]
TOOLING_TOC = [
    ("hirsel-explain", "<code>hirsel explain</code>"),
    ("hirsel-prof", "<code>hirsel prof</code>"),
    ("record-and-replay", "Record &amp; replay"),
    ("aarch64-cross-compiling", "AArch64 cross-compiling"),
]
PACKAGES_TOC = [
    ("browsing-and-adding", "Browsing and adding packages"),
    ("preview-trust", "Preview trust configuration"),
    ("auditing-authority", "Auditing package authority"),
    ("enrolling-and-publishing", "Enrolling a scope and publishing"),
]

PLACE_STARTER = [
    "hirsel new app --place",
    "cd app",
    "hirsel test",
    "hirsel sdk ts . --output .bindings",
    "hirsel dev",
]


def prose(md: str, ref: str) -> str:
    """One paragraph of hand-written copy in inline Markdown (code spans and links)."""
    return render_inline(md, ref, lambda url, _ref: url)


def architecture_part_html(ref: str) -> str:
    p = lambda md: f"<p>{prose(md, ref)}</p>"
    return "\n".join(
        [
            part_open(
                1,
                "architecture",
                "Architecture",
                "Hirsel collapses your HTTP server, database, live subscriptions, and scheduled jobs into one executable. "
                "Four design choices hold the stack together.",
            ),
            heading("h2", "collapsed-backend-and-store", "Collapsed backend and store"),
            p(
                "A Runner Place compiles your schema and endpoints alongside live queries and periodic jobs using `store@1`, "
                "a copy-on-write B+tree engine written in Hirsel. Reads run on snapshots while a single fenced writer orders "
                "mutations through a checksummed journal. Durability beyond local disk relies on S3-compatible object storage "
                "alone, giving you point-in-time recovery without running a database cluster on the side."
            ),
            heading("h2", "checked-capabilities", "Checked capabilities"),
            p(
                "Every host resource enters as an explicit parameter: `Dir`, `Net`, `Clock`, `Random`, `Secret`, `Env`, "
                "`Tasks`, and `Foreign`. Functions without a capability parameter cannot reach that host surface, and "
                "`hirsel.hcfg` lists the exact grants a program receives at launch."
            ),
            heading("h2", "deterministic-simulation-and-replay", "Deterministic simulation and replay"),
            p(
                "One build behaves identically for the same inputs and limits, including step counts and where it runs out of "
                "memory, unless it calls native `Foreign` code or a run stop ends it. Replace host capabilities with `std.sim` "
                "and run `hirsel test --sim --seeds 100` to exercise crashes, network splits and S3 recovery without a network "
                "or a disk. Capture production runs with `hirsel run --record` and reproduce them offline with "
                "`hirsel tape replay`, which takes no grants."
            ),
            heading("h2", "fast-output-and-hard-caps", "Fast output and hard caps"),
            p(
                "Dev builds use Cranelift, release output uses LLVM, and neither needs a garbage collector or lifetime "
                "annotations. Wrap untrusted work in `bound bytes` and `bound steps` so runaway inputs return catchable "
                "errors instead of killing the host."
            ),
            part_close("architecture"),
        ]
    )


def packages_part_html(ref: str, parser, query) -> str:
    card = lambda lines, label: render_code_card(lines, "sh", parser, query, label)
    p = lambda md: f"<p>{prose(md, ref)}</p>"
    return "\n".join(
        [
            part_open(
                6,
                "packages",
                "Packages and registry",
                prose(
                    "The public registry at [`https://pkg.hirsel.ai`](https://pkg.hirsel.ai) serves signed, content-addressed "
                    "libraries with verified public interfaces and capability audits. Every published release carries a SHA-256 "
                    "content root, an entry in the append-only release log, and an authority card listing every capability kind "
                    "the code can reach.",
                    ref,
                ),
            ),
            heading("h2", "browsing-and-adding", "Browsing and adding packages"),
            p(
                "Inspect any library in the browser at `https://pkg.hirsel.ai/p/<name>@<major>`, or search by name, function, "
                "type, or pure status at [`https://pkg.hirsel.ai/search`](https://pkg.hirsel.ai/search)."
            ),
            card(["hirsel add hirsel.ai/archive@1", "hirsel update"], "packages-add"),
            p(
                "`hirsel add` verifies the release log, replays the status log for retirements and OSV advisories, checks the "
                "content root, updates `hirsel.hcfg` and `hirsel.lock`, and records the `authority` ceiling. By default, an add "
                "or update without an exact version skips releases younger than 72 hours. Name an exact version such as "
                "`hirsel.ai/archive@1.2.0` to take a newer one."
            ),
            heading("h2", "preview-trust", "Preview trust configuration"),
            p(
                "While `https://pkg.hirsel.ai` runs as a single-operator preview with quorum 0, named adds require an explicit "
                "`Preview` entry with pinned keys in `~/.config/hirsel/config.hcfg`. Each package page on "
                "[`https://pkg.hirsel.ai`](https://pkg.hirsel.ai) prints the active block rendered from the live registry keys."
            ),
            heading("h2", "auditing-authority", "Auditing package authority"),
            p(
                "Every package row in `hirsel.hcfg` declares an `authority` list. Pure libraries work with `authority: []`. "
                "Run `hirsel audit` to check the entire closure against its declared ceilings and both signed logs."
            ),
            card(["hirsel audit", "hirsel audit --json"], "packages-audit"),
            p(
                "`hirsel audit` exits with status `2` when any library reaches a capability outside its declared ceiling, and "
                "flags retired releases or active OSV advisories."
            ),
            heading("h2", "enrolling-and-publishing", "Enrolling a scope and publishing"),
            p(
                "Published libraries use scoped names such as `github.com/acme/json@1` or `acme.dev/json@1`. Before your first "
                "release, enroll the scope so the service knows which subjects may sign uploads:"
            ),
            "<ul>"
            + "".join(
                f"<li>{p(md)}</li>"
                for md in (
                    "GitHub organizations publish the canonical `hirsel-enroll-v1=<digest>` line in the organization "
                    "description and authorize exact GitHub OIDC workflow selectors.",
                    "Custom domains serve `https://<host>/.well-known/hirsel-registry.json` over HTTPS with no redirects, "
                    "naming the origin and scope alongside authorized OIDC or Ed25519 subjects.",
                )
            )
            + "</ul>",
            p("Once enrolled, publish a single member or a full workspace in dependency order:"),
            card(["hirsel registry publish", "hirsel registry publish --workspace"], "packages-publish"),
            p(
                "The server compiles the package in an isolated admission worker, computes its authority card and public API "
                "facts, and commits the release to the signed log. Read the [registry specification](/docs/spec/registry/) and "
                "[packages specification](/docs/spec/packages/) for the full wire and trust contracts."
            ),
            part_close("packages"),
        ]
    )


def tooling_part_html(ref: str, parser, query) -> str:
    card = lambda lines, lang, label: render_code_card(lines, lang, parser, query, label)
    explain_cmd = card(
        [
            "hirsel explain OWN-7               # normative rule + refused example",
            "hirsel explain clock               # find core & std module declarations",
            "hirsel explain --list              # list every rule ID (--json supported)",
            "hirsel inspect --std --interface   # exact std signatures for this binary",
        ],
        "sh",
        "tooling-explain",
    )
    prof_cmd = card(
        [
            "hirsel prof run . --release --pmu cycles,branch-misses --out run1.hprof -- ARGS",
            "hirsel prof replay . --tape run.tape --mem=exact --out mem.hprof",
            "hirsel prof top run1.hprof --limit 10",
            "hirsel prof annotate run1.hprof main.hirsel:42",
            "hirsel prof diff run1.hprof run2.hprof",
        ],
        "sh",
        "tooling-prof",
    )
    replay_cmd = card(
        [
            "hirsel run app --record session.tape --dir inputs --grant Stdout -- input.json",
            "hirsel tape replay app --tape session.tape",
            "hirsel tape replay app --tape session.tape --diagnose",
            "hirsel tape show session.tape --include-credentials",
            "hirsel test app --replay",
        ],
        "sh",
        "tooling-replay",
    )
    aarch64_cmd = card(
        [
            "hirsel build app --release --target aarch64-unknown-linux-gnu -o app-arm64",
            "hirsel build app --release --target aarch64-apple-darwin -o app-mac",
            "hirsel test app --target aarch64-unknown-linux-gnu \\",
            "  --emulator qemu-aarch64 --sysroot /path/to/aarch64-sysroot",
        ],
        "sh",
        "tooling-aarch64",
    )
    rec_url = f"{GITHUB_REPO}/blob/{ref}/docs/recording.md"
    return "\n".join(
        [
            part_open(
                5,
                "tooling",
                "Tooling",
                "Built-in CLI tools for inspecting rules, sampling CPU and replay memory, recording and replaying runs, and cross-compiling for AArch64 Linux and Apple Silicon macOS.",
            ),
            heading("h2", "hirsel-explain", "<code>hirsel explain</code>"),
            "<p>When the compiler refuses code, it prints a short rule code (such as <code>OWN-7</code>). "
            "Run <code>hirsel explain RULE</code> to print the rule and a refused example from the installed binary, "
            "or pass a module keyword or <code>--list</code> (with optional <code>--json</code>). See the "
            '<a href="/docs/spec/diagnostics/">diagnostics specification</a> for the error contract.</p>',
            explain_cmd,
            heading("h2", "hirsel-prof", "<code>hirsel prof</code>"),
            "<p><code>hirsel prof</code> captures portable SQLite profiles (<code>.hprof</code>) from live runs "
            "(<code>prof run</code>, <code>prof attach</code>) and deterministic tape replays (<code>prof replay --mem=exact</code>). "
            'Query profiles with <code>top</code>, <code>annotate</code>, <code>peak-mem</code>, <code>callers</code>, <code>diff</code>, '
            '<code>sql</code>, or <code>export --format pprof</code>. See <a href="#find-the-hot-spot-with-hirsel-prof">Cookbook &sect;7</a> '
            'and the <a href="/docs/spec/profiling/">profiling specification</a>.</p>',
            prof_cmd,
            heading("h2", "record-and-replay", "Record and replay"),
            "<p>Pass <code>--record FILE.tape</code> to record every host provider input and delivery of a run into a new, owner-only tape file, "
            "without altering the program (<a href=\"/docs/spec/capabilities/#cap-9-recording-is-outside-the-program\">recording is outside the program</a>). "
            "Replay the tape with <code>hirsel tape replay</code>, which takes no grants; a program that can reach native <code>Foreign</code> code cannot be recorded or replayed; "
            "a contained (WebAssembly) foreign module can. "
            f'Full format and verdict rules live in <a href="{html.escape(rec_url, quote=True)}">docs/recording.md</a>.</p>',
            replay_cmd,
            heading("h2", "aarch64-cross-compiling", "AArch64 cross-compiling"),
            "<p>The installed toolchain ships the runtime archives and link kits for <code>x86_64-unknown-linux-gnu</code>, "
            "<code>aarch64-unknown-linux-gnu</code> and <code>aarch64-apple-darwin</code>. "
            "Pass <code>--target aarch64-unknown-linux-gnu</code> to <code>hirsel build</code> to emit a native AArch64 ELF binary, "
            "or <code>--target aarch64-apple-darwin</code> for an Apple Silicon Mach-O binary; "
            "add <code>--emulator</code> and <code>--sysroot</code> when running or testing under QEMU. See "
            '<a href="/docs/spec/cli/">the CLI specification</a> for native build and target options.</p>',
            aarch64_cmd,
            part_close("tooling"),
        ]
    )


def heading(tag: str, hid: str, text: str) -> str:
    return f'<{tag} id="{hid}">{text}<a class="anchor" href="#{hid}" aria-label="Link to section">#</a></{tag}>'


def part_open(no: int, pid: str, title: str, intro_html: str, banner_html: str = "") -> str:
    """A Part's opening. A Part with questions (site_checks.DOCS) gets its body wrapped, so its
    "Test your reading" card can stand beside it in the rail; part_close(pid) closes either."""
    banner = f'<div class="release-note">{banner_html}</div>' if banner_html else ""
    first = " first" if no == 1 else ""
    check = " has-check" if DOCS_CHECKS.get(pid) else ""
    body = '<div class="part-body">' if check else ""
    return (
        f'<section class="part{first}{check}" aria-labelledby="{pid}">{body}'
        f'<p class="part-no">{no:02d}</p>'
        f'<h2 class="part-title" id="{pid}">{title}</h2>'
        f'<p class="part-lead">{intro_html}</p>{banner}'
    )


def part_close(pid: str) -> str:
    return f"</div>{docs_check(pid)}</section>" if DOCS_CHECKS.get(pid) else "</section>"


def install_part_html(install_sh: str, ref: str, parser, query) -> str:
    tag_example = ref if ref != "main" else "v0.4.1-pre"
    card = lambda lines, lang, label: render_code_card(lines, lang, parser, query, label)
    one_liner = card(["curl -fsSL https://hirsel.ai/install.sh | sh"], "sh", "install-one-liner")
    quickstart = card(
        [
            "hirsel new hello && cd hello",
            "hirsel check     # types, ownership, capabilities and bounds",
            "hirsel test      # every @test in its own process",
            "hirsel run       # build a native binary and run it",
            "hirsel build --release -o hello",
        ],
        "sh",
        "install-quickstart",
    )
    options = card(
        [
            "# Pin a specific release tag",
            f"curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={tag_example} sh",
            "",
            "# Custom install directory (default: $HOME/.hirsel)",
            'curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh',
            "",
            "# Skip editing shell rc files (.bashrc / .zshrc / fish)",
            "curl -fsSL https://hirsel.ai/install.sh | sh -s -- --no-modify-path",
        ],
        "sh",
        "install-options",
    )
    maintenance = " --quiesced" if "\n# bootstrap_tag=" in install_sh else ""
    uninstall = card(
        [f"curl -fsSL https://hirsel.ai/install.sh | sh -s -- --uninstall{maintenance}"],
        "sh",
        "install-uninstall",
    )
    source = card(install_sh.splitlines(), "sh", "install-sh-source")
    install_lines = len(install_sh.splitlines())
    return "\n".join(
        [
            part_open(
                2,
                "install",
                "Install",
                prose(
                    "One toolchain bundles Cranelift, LLVM, the standard library, the simulation runtime, the profiler, and a "
                    "link kit alongside `store@1` and `runner@1`. The installer verifies the archive against `SHA256SUMS` and "
                    "links `hirsel` into `~/.hirsel/bin` without altering system packages.",
                    ref,
                ),
            ),
            one_liner,
            '<div class="info-grid">'
            '<div class="info-card"><h3>Linux</h3><p><code>x86_64</code> with <code>glibc 2.28+</code>. '
            "Linux on musl is not yet supported.</p></div>"
            '<div class="info-card"><h3>macOS</h3><p>Apple Silicon (<code>aarch64-apple-darwin</code>), macOS 26 or later. '
            "The toolchain is ad-hoc signed, not notarized; installing with <code>curl | sh</code> needs no extra step. "
            "<code>hirsel prof</code> sampling is Linux-only for now.</p></div>"
            "</div>",
            heading("h2", "first-place", "Your first Place"),
            "<p>"
            + prose(
                "Run `hirsel new app --place` to create a stateful backend with a durable table, a live browser view, local "
                "JWT auth, simulated S3 storage, and tests. Use `hirsel new hello` when you want a small standalone binary "
                "without Runner.",
                ref,
            )
            + "</p>",
            card(PLACE_STARTER, "sh", "install-first-place"),
            heading("h2", "first-project", "Your first project"),
            "<p><code>hirsel new</code> scaffolds a package with <code>hirsel.hcfg</code>, "
            "<code>main.hirsel</code> and <code>tests.hirsel</code>:</p>",
            quickstart,
            "<h3>Generated <code>main.hirsel</code></h3>",
            card(STARTER_MAIN.splitlines(), "hirsel", "install-starter-main"),
            "<h3>Generated <code>tests.hirsel</code></h3>",
            card(STARTER_TESTS.splitlines(), "hirsel", "install-starter-tests"),
            heading("h2", "options", "Pin a version or uninstall"),
            "<p>Pin a release, choose an install prefix, or leave your shell rc files alone:</p>",
            options,
            ("<p>Stop Hirsel processes before removing owned versions and PATH entries.</p>"
             if maintenance else "<p>Remove installed versions and installer PATH entries.</p>"),
            uninstall,
            heading("h2", "source", "Read the installer"),
            "<p>The installer served at <code class=\"w\">https://hirsel.ai/install.sh</code> is shown verbatim below.</p>",
            f'<details class="source-drawer"><summary><span>Show <code>install.sh</code></span>'
            f'<span class="hint">{install_lines} lines &middot; POSIX sh</span></summary>{source}</details>',
            part_close("install"),
        ]
    )


def build_std_page(api_index_md: str, ref: str, parser, query, groups) -> str:
    lines = api_index_md.splitlines()
    modules: list[tuple[str, str, bool, str, str]] = []
    total_modules = 0
    total_extends = 0
    total_ops = 0
    related: list[tuple[str, str]] = []
    in_related = False

    row_re = re.compile(r"^\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|\s*(yes|)\s*\|\s*(\d+)\s*\|\s*(.*?)\s*\|$")
    total_re = re.compile(r"^\|\s*\*\*total\*\*\s*\|\s*\*\*(\d+)\s+of\s+(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*")
    rel_re = re.compile(r"^-\s*\[([^\]]+)\]\(([^)]+)\)$")

    for line in lines:
        s = line.strip()
        if s.startswith("## Related module contracts"):
            in_related = True
            continue
        if in_related:
            rm = rel_re.match(s)
            if rm:
                related.append((rm.group(1), rewrite_human_href(rm.group(2), ref)))
            continue
        m = row_re.match(s)
        if m:
            mod, href, ext, ops_count, ops = m.groups()
            modules.append((mod, rewrite_human_href(href, ref), ext == "yes", ops_count, ops))
            continue
        tm = total_re.match(s)
        if tm:
            total_extends, total_modules, total_ops = int(tm.group(1)), int(tm.group(2)), int(tm.group(3))

    if not total_modules:
        total_modules = len(modules)
        total_extends = sum(1 for item in modules if item[2])
        total_ops = sum(int(item[3]) for item in modules)

    rows_html: list[str] = []
    for mod, href, is_ext, ops_count, ops in modules:
        search_blob = html.escape(f"{mod} {ops}".lower(), quote=True)
        ext_html = '<span class="ext-badge">extends core</span>' if is_ext else ""
        rows_html.append(
            f'<tr id="std-{html.escape(mod, quote=True)}" data-mod="{html.escape(mod, quote=True)}" '
            f'data-ext="{"yes" if is_ext else "no"}" data-search="{search_blob}">'
            f'<td><a class="mod-link" href="{html.escape(href, quote=True)}">{html.escape(mod)}</a></td>'
            f"<td>{ext_html}</td>"
            f'<td class="ops-num">{ops_count}</td>'
            f'<td class="ops-cell">{html.escape(ops)}</td>'
            f"</tr>"
        )

    inspect_block = render_code_card(
        [
            "hirsel inspect --core --interface   # exact core signatures",
            "hirsel inspect --std --interface    # exact std signatures and core extensions",
        ],
        "sh",
        parser,
        query,
        "std-inspect",
    )

    related_items = "".join(
        f'<li><a href="{html.escape(href, quote=True)}"><code>{html.escape(name)}</code></a></li>'
        for name, href in related
    )
    overview_url = f"{GITHUB_REPO}/blob/{ref}/core/std/API.md"

    body_html = "\n".join(
        [
            '<h2 id="modules">All modules<a class="anchor" href="#modules" aria-label="Link to section">#</a></h2>',
            '<p>Modules are called directly by path (<code>std.json.parse</code>, <code>std.http.serve</code>) with no imports. '
            'Modules marked <strong>extends core</strong> merge into their core module name (for example, <code>list.sort</code>). '
            f'Read the <a href="{html.escape(overview_url, quote=True)}">API overview on GitHub</a> or click any module for its full contract.</p>',
            '<div class="std-controls">',
            f'  <input class="std-search" id="stdSearch" type="search" placeholder="Filter {total_modules} modules or {total_ops:,} operations" aria-label="Filter standard library modules and operations">',
            '  <div class="std-filters" role="group" aria-label="Module filter">',
            f'    <button class="pill-btn" type="button" data-filter="all" aria-pressed="true">All ({total_modules})</button>',
            f'    <button class="pill-btn" type="button" data-filter="ext" aria-pressed="false">Extends core ({total_extends})</button>',
            "  </div>",
            "</div>",
            f'<p class="std-count" id="stdCount">{total_modules} of {total_modules} modules shown</p>',
            '<div class="table-wrap"><table id="stdTable">'
            "<thead><tr><th>Module</th><th>Scope</th><th>Ops</th><th>Operations</th></tr></thead>"
            f"<tbody>{''.join(rows_html)}</tbody></table></div>",
            '<h2 id="related">Related module contracts<a class="anchor" href="#related" aria-label="Link to section">#</a></h2>',
            f"<ul>{related_items}</ul>",
            '<h2 id="inspect">Exact signatures from your binary<a class="anchor" href="#inspect" aria-label="Link to section">#</a></h2>',
            "<p>Your installed toolchain prints the exact declarations and types it compiles against:</p>",
            inspect_block,
        ]
    )

    toc = [
        ("modules", f"All modules ({total_modules})"),
        ("related", "Related contracts"),
        ("inspect", "CLI inspection"),
    ]
    eyebrow = f"Standard library · {total_modules} modules · {total_ops:,} ops"
    if ref != "main":
        eyebrow += f" · {ref}"
    body_html = with_check(body_html, page_check("std", "std"))
    return render_page(
        slug="/docs/std/",
        title="Hirsel Standard Library — Module & Operation Index",
        description=f"Browse all {total_modules} Hirsel standard library modules and {total_ops:,} operations with instant filtering and links to every module contract.",
        eyebrow=eyebrow,
        heading="Standard library",
        lead=(
            f"Every <code>std</code> module and operation in Hirsel ({total_modules} modules, "
            f"{total_extends} core extensions, {total_ops:,} operations). Filter live below or run "
            "<code class=\"w\">hirsel inspect --std --interface</code> for exact local signatures."
        ),
        body_html=body_html,
        nav_key="std",
        sidebar_html=render_sidebar(groups, active_page="std", page_toc=toc, ref=ref),
        pager=(("/docs/", "Docs"), ("/docs/spec/", "Spec reference")),
        ref=ref,
        markdown_alternates=["/api-index.md"],
    )


def build_docs_pages(
    *,
    primer_md: str,
    cookbook_md: str,
    api_index_md: str,
    install_sh: str,
    ref: str,
    parser,
    query,
) -> dict[str, str]:
    spec_set = set(list_spec_files(ref))
    human_href = lambda url, r: rewrite_human_href(url, r, spec_set)
    used_ids = set(PART_IDS) | {
        hid for toc in (ARCHITECTURE_TOC, INSTALL_TOC, TOOLING_TOC, PACKAGES_TOC) for hid, _ in toc
    }
    primer_lead, primer_body, primer_toc, primer_banner = render_markdown(
        primer_md,
        parser=parser,
        query=query,
        ref=ref,
        label="docs/PRIMER.md",
        used_ids=used_ids,
        href_rewriter=human_href,
    )
    cook_lead, cook_body, cook_toc, cook_banner = render_markdown(
        cookbook_md,
        parser=parser,
        query=query,
        ref=ref,
        label="docs/COOKBOOK.md",
        used_ids=used_ids,
        href_rewriter=human_href,
    )
    groups = [
        ("Architecture", "architecture", ARCHITECTURE_TOC),
        ("Install", "install", INSTALL_TOC),
        ("Language", "language", primer_toc),
        ("Cookbook", "cookbook", cook_toc),
        ("Tooling", "tooling", TOOLING_TOC),
        ("Packages", "packages", PACKAGES_TOC),
    ]
    body = "\n".join(
        [
            architecture_part_html(ref),
            install_part_html(install_sh, ref, parser, query),
            part_open(3, "language", "Language", primer_lead, primer_banner),
            primer_body,
            part_close("language"),
            part_open(4, "cookbook", "Cookbook", cook_lead, cook_banner),
            cook_body,
            part_close("cookbook"),
            tooling_part_html(ref, parser, query),
            packages_part_html(ref, parser, query),
        ]
    )
    docs_page = render_page(
        slug="/docs/",
        title="Hirsel docs: architecture, install, language, cookbook, tooling, and packages",
        description=(
            "Install the toolchain, see how one compiled binary unifies your backend and database, work through checked "
            "cookbook recipes, and audit signed packages from https://pkg.hirsel.ai. Continuous integration checks every "
            "code block on this page."
        ),
        eyebrow=f"Docs · {ref}" if ref != "main" else "Docs",
        heading="Hirsel docs",
        lead=prose(
            "Install the toolchain, see how one compiled binary unifies your backend and database, work through checked "
            "cookbook recipes, and audit signed packages from [`https://pkg.hirsel.ai`](https://pkg.hirsel.ai). Continuous "
            "integration checks every code block on this page.",
            ref,
        ),
        body_html=body,
        nav_key="docs",
        sidebar_html=render_sidebar(groups, active_page="docs", page_toc=[], ref=ref),
        pager=(None, ("/docs/std/", "Standard library")),
        ref=ref,
        markdown_alternates=["/primer.md", "/cookbook.md"],
    )
    pages = {
        "docs/index.html": docs_page,
        "docs/std/index.html": build_std_page(api_index_md, ref, parser, query, groups),
    }
    pages.update(
        build_spec_pages(
            ref=ref,
            parser=parser,
            query=query,
            docs_groups=groups,
            render_markdown_fn=render_markdown,
            slug_fn=slugify_github,
        )
    )
    return pages


def main() -> None:
    parser_cli = argparse.ArgumentParser(description=__doc__)
    parser_cli.add_argument("--out-dir", type=Path, metavar="DIR", required=True)
    parser_cli.add_argument("--release-tag", metavar="TAG")
    args = parser_cli.parse_args()
    ensure_binding(__file__)
    src = args.out_dir
    with tempfile.TemporaryDirectory(prefix="site-docs-") as temp:
        _grammar, ts_parser, ts_query = load_grammar(temp)
        pages = build_docs_pages(
            primer_md=(src / "primer.md").read_text(encoding="utf-8"),
            cookbook_md=(src / "cookbook.md").read_text(encoding="utf-8"),
            api_index_md=(src / "api-index.md").read_text(encoding="utf-8"),
            install_sh=(src / "install.sh").read_text(encoding="utf-8"),
            ref=args.release_tag or "main",
            parser=ts_parser,
            query=ts_query,
        )
    for rel, content in pages.items():
        dest = args.out_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
