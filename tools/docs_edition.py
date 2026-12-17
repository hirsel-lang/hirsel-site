#!/usr/bin/env python3
"""Immutable tag editions of the docs at /docs/<tag>/.

An edition is published once, from a site built for that tag, and its bytes never change:

  publish  Serve a built _site (tools/build_site.py --release-tag TAG) with the site server,
           fetch every Hirsel docs page it renders, take the page's Markdown alternate, the
           search index and both llms files, move every docs URL under /docs/TAG/ by the exact
           route and alternate map, check that every link and anchor inside the edition
           resolves, and write editions/TAG/ with manifest.json naming every file's SHA-256.
  guard    Before a deploy: every edition the live site lists must be in this repository with
           the same manifest digest, so a later publication cannot change an earlier one.
  verify   After a deploy: every file of every edition is served with its manifest digest by the
           Fly origin and through Cloudflare (which may add one logged script of its own to
           HTML), and an edition page negotiates its Markdown alternate.

tools/build_site.py calls install(), which verifies each edition against its manifest, copies it
into _site/docs/TAG/, writes /docs/editions.json and returns the edition's `_headers` rules.

Site-authored guides (content/docs/: install, packages) are not part of an edition. An edition
links to their live pages, which carry the live install matrix.

Usage: tools/docs_edition.py publish --site DIR --tag TAG --hirsel-repo REPO [--server BIN] [--hirsel BIN]
       tools/docs_edition.py guard [--live URL]
       tools/docs_edition.py verify [--live URL] [--origin URL]
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from site_data import html_id
from site_paths import SITE_REPO
from site_routes import GUIDES, ORIGIN

EDITIONS = SITE_REPO / "editions"
MANIFEST = "manifest.json"
SCHEMA = 1
TAG_RE = re.compile(r"^v\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$")
LIVE = ORIGIN
UA = {"User-Agent": "Hirsel-Site-Deploy/1"}
PAGE_CACHE = "public, max-age=0, must-revalidate"
FLY_ORIGIN = "https://hirsel-site.fly.dev"

# Site-authored guides and non-/docs/ pages (such as /why/ and its /docs/why.md alternate) stay
# live: an edition links to them, never copies them.
LIVE_GUIDES = (
    {r.route for r in GUIDES if r.origin == "site" and r.source}
    | {r.alt for r in GUIDES if r.origin == "site" and r.alt}
    | {r.route for r in GUIDES if not r.route.startswith("/docs/")}
    | {r.alt for r in GUIDES if not r.route.startswith("/docs/") and r.alt}
)

ATTR_RE = re.compile(r'((?:href|src|data-index)=")(/[^"#?]*)(\?[^"#]*)?(#[^"]*)?(")')
ABS_RE = re.compile(r"(https://hirsel\.ai)(/[^\s\"'<>()\[\]#?&`]*)(#[^\s\"'<>()\[\]&`]*)?")
MD_LINK_RE = re.compile(r"(\]\()(/[^)\s#?]*)(#[^)\s]*)?(\))")
ID_RE = re.compile(r'\sid="([^"]+)"')
LINK_RULE_RE = re.compile(r'^\s+Link:\s*<([^>]+)>;\s*rel="alternate";\s*type="text/markdown"')


def tag_key(tag: str) -> tuple:
    """Release order: v0.4.10 after v0.4.9, and a tag after its pre-releases' shared prefix."""
    core, _, pre = tag[1:].partition("-")
    return (tuple(int(n) for n in core.split(".")), pre == "", pre)


def sha256(data: bytes) -> str:
    return "sha256:" + hashlib.sha256(data).hexdigest()


def prefix(tag: str) -> str:
    return f"/docs/{tag}/"


def page_file(route: str) -> str:
    """The edition file of a docs route: /docs/ is index.html, /docs/std/json/ is std/json/index.html."""
    rest = route[len("/docs/"):]
    return f"{rest}index.html"


def markdown_file(route: str) -> str:
    """The edition Markdown of a docs route: /docs/language/ is language.md."""
    return route[len("/docs/"):].rstrip("/") + ".md"


# ---- Publication ------------------------------------------------------------------------------

def alternates_of(headers: str) -> dict[str, str]:
    """route -> Markdown alternate URL, from a built `_headers`."""
    out: dict[str, str] = {}
    pattern = None
    for line in headers.splitlines():
        if line and not line[0].isspace() and not line.startswith("#"):
            pattern = line.strip()
        elif pattern and (m := LINK_RULE_RE.match(line)):
            out[pattern] = m.group(1)
    return out


def url_map(tag: str, routes: list[str], alternates: dict[str, str]) -> dict[str, str]:
    """Every current URL path that the edition replaces, and its edition URL path."""
    p = prefix(tag)
    m: dict[str, str] = {}
    for route in routes:
        m[route] = p + route[len("/docs/"):]
        if alt := alternates.get(route):
            m[alt] = p + markdown_file(route)
    m["/llms.txt"] = p + "llms.txt"
    m["/llms-full.txt"] = p + "llms-full.txt"
    m["/search-index.json"] = p + "search.json"
    return m


def relocate(text: str, m: dict[str, str]) -> str:
    def attr(match: re.Match) -> str:
        path = match.group(2)
        if path not in m:
            return match.group(0)
        query = "" if path == "/search-index.json" else (match.group(3) or "")
        return match.group(1) + m[path] + query + (match.group(4) or "") + match.group(5)

    def absolute(match: re.Match) -> str:
        path = match.group(2)
        return match.group(1) + m[path] + (match.group(3) or "") if path in m else match.group(0)

    def md_link(match: re.Match) -> str:
        path = match.group(2)
        return match.group(1) + m[path] + (match.group(3) or "") + match.group(4) if path in m else match.group(0)

    return MD_LINK_RE.sub(md_link, ABS_RE.sub(absolute, ATTR_RE.sub(attr, text)))


def relocate_index(raw: bytes, m: dict[str, str]) -> bytes:
    index = json.loads(raw)
    for page in index["p"]:
        page[0] = m.get(page[0], page[0])
    return json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def closure_errors(tag: str, files: dict[str, bytes], m: dict[str, str],
                   earlier: dict[str, set[str]]) -> list[str]:
    """Every docs link inside the edition lands inside it, on an id its target page has, or on a
    file of an earlier published edition (earlier: prefix -> file names); nothing still points at
    a URL the edition replaces, other than the live site-authored guides."""
    p = prefix(tag)
    ids = {name: set(ID_RE.findall(data.decode("utf-8"))) for name, data in files.items() if name.endswith(".html")}
    errs: list[str] = []

    def check(source: str, path: str, anchor: str) -> None:
        if path.startswith(p):
            rel = path[len(p):]
            target = rel + "index.html" if rel == "" or rel.endswith("/") else rel
            if target not in files:
                errs.append(f"{source}: {path} is not in the edition")
                return
            if anchor:
                # A Markdown anchor is its heading's GitHub slug; the page's id is html_id(slug).
                page, want = (target, anchor) if target.endswith(".html") else (rel[: -len(".md")] + "/index.html", html_id(anchor))
                if page in ids and want not in ids[page]:
                    errs.append(f"{source}: {path}#{anchor} names no id on {p}{page[: -len('index.html')]}")
        elif older := next((q for q in earlier if path.startswith(q)), None):
            rel = path[len(older):]
            if (rel + "index.html" if rel == "" or rel.endswith("/") else rel) not in earlier[older]:
                errs.append(f"{source}: {path} is not in the published edition {older}")
        elif path in m and path not in LIVE_GUIDES:
            errs.append(f"{source}: {path} still points at the unversioned docs")
        elif path.startswith("/docs/") and path not in LIVE_GUIDES and path != "/docs/editions.json":
            errs.append(f"{source}: {path} points into unversioned docs space")

    for name, data in sorted(files.items()):
        if name == MANIFEST:
            continue
        if name == "search.json":
            index = json.loads(data)
            for entry in index["e"]:
                url = index["p"][entry[0]][0]
                if url.startswith(p) and entry[1]:
                    check(f"search.json entry {entry[2]!r}", url, entry[1])
                elif url.startswith("/docs/"):
                    check(f"search.json entry {entry[2]!r}", url, "")
            continue
        text = data.decode("utf-8")
        for match in ATTR_RE.finditer(text):
            check(name, match.group(2), (match.group(4) or "#")[1:])
        for match in ABS_RE.finditer(text):
            check(name, match.group(2), (match.group(3) or "#")[1:])
        if name.endswith((".md", ".txt")):
            for match in MD_LINK_RE.finditer(text):
                check(name, match.group(2), (match.group(3) or "#")[1:])
    return errs


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def fetch(url: str, headers: dict[str, str] | None = None) -> tuple[int, dict, bytes]:
    req = Request(url, headers={**UA, **(headers or {})})
    try:
        response = urlopen(req, timeout=30)
    except HTTPError as error:
        response = error
    with response:
        return response.code, response.headers, response.read()


def git_commit(repo: Path, ref: str) -> str:
    return subprocess.run(["git", "rev-parse", f"{ref}^{{commit}}"], cwd=repo, capture_output=True,
                          text=True, check=True).stdout.strip()


def publish(site: Path, tag: str, hirsel_repo: Path, server: Path | None, hirsel: str) -> int:
    if not TAG_RE.match(tag):
        sys.exit(f"docs_edition: {tag!r} is not a release tag")
    dest = EDITIONS / tag
    if dest.exists():
        sys.exit(f"docs_edition: {dest} exists; an edition is published once and never changed")
    site = site.resolve()
    data = json.loads((site / "data" / "site-data.json").read_text(encoding="utf-8"))
    built_ref = json.loads((site / "search-index.json").read_text(encoding="utf-8"))["ref"]
    if built_ref != tag:
        sys.exit(f"docs_edition: {site} was built for {built_ref}, not {tag}")
    # Only the docs space is versioned; /why/ is a site page and stays live.
    routes = [page["route"] for page in data["doc_pages"]
              if page["route"].startswith("/docs/") and page["route"] not in LIVE_GUIDES]
    alternates = alternates_of((site / "_headers").read_text(encoding="utf-8"))
    m = url_map(tag, routes, alternates)

    with tempfile.TemporaryDirectory(prefix="docs-edition-") as temp:
        if server is None:
            server = Path(temp) / "hirsel-site"
            subprocess.run([hirsel, "build", "--release", "-o", str(server)], cwd=SITE_REPO, check=True)
        root = Path(temp) / "root"
        root.mkdir()
        (root / "_site").symlink_to(site)
        port = free_port()
        proc = subprocess.Popen([str(server.resolve())], cwd=root, env={**os.environ, "PORT": str(port)},
                                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        try:
            base = f"http://127.0.0.1:{port}"
            for _ in range(100):
                try:
                    if fetch(base + "/healthz")[0] == 200:
                        break
                except OSError:
                    time.sleep(0.1)
            else:
                sys.exit("docs_edition: the site server did not start")
            files: dict[str, bytes] = {}
            csp = None
            for route in routes:
                status, headers, body = fetch(base + route, {"Accept": "text/html"})
                if status != 200:
                    sys.exit(f"docs_edition: {route} answered {status}")
                csp = csp or headers.get("Content-Security-Policy")
                files[page_file(route)] = relocate(body.decode("utf-8"), m).encode("utf-8")
                if alt := alternates.get(route):
                    text = (site / alt.lstrip("/")).read_text(encoding="utf-8")
                    files[markdown_file(route)] = relocate(text, m).encode("utf-8")
        finally:
            proc.send_signal(signal.SIGTERM)
            proc.wait(timeout=15)
    files["search.json"] = relocate_index((site / "search-index.json").read_bytes(), m)
    for name in ("llms.txt", "llms-full.txt"):
        files[name] = relocate((site / name).read_text(encoding="utf-8"), m).encode("utf-8")

    earlier = {prefix(t): set(man["files"]) for t, man, _ in editions()}
    errs = closure_errors(tag, files, m, earlier)
    if errs:
        sys.exit("docs_edition: the edition does not close:\n  " + "\n  ".join(errs[:60])
                 + (f"\n  … {len(errs) - 60} more" if len(errs) > 60 else ""))
    manifest = {
        "schema": SCHEMA,
        "tag": tag,
        "published_from": {"hirsel": git_commit(hirsel_repo, tag), "site": git_commit(SITE_REPO, "HEAD")},
        "csp": csp,
        "pages": [p for p in sorted(files) if p.endswith("index.html")],
        "files": {name: sha256(body) for name, body in sorted(files.items())},
    }
    for name, body in files.items():
        out = dest / name
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(body)
    (dest / MANIFEST).write_text(json.dumps(manifest, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    total = sum(len(b) for b in files.values())
    print(f"docs_edition: published {tag}: {len(files)} files, {total} bytes, "
          f"manifest {sha256((dest / MANIFEST).read_bytes())}")
    return 0


# ---- Installation into a built site -------------------------------------------------------------

def editions(root: Path = EDITIONS) -> list[tuple[str, dict, bytes]]:
    """(tag, manifest, manifest bytes) for every edition, each verified file by file."""
    out = []
    if not root.is_dir():
        return out
    for d in sorted((p for p in root.iterdir() if p.is_dir()), key=lambda p: tag_key(p.name)):
        raw = (d / MANIFEST).read_bytes()
        manifest = json.loads(raw)
        if manifest.get("schema") != SCHEMA or manifest.get("tag") != d.name or not TAG_RE.match(d.name):
            sys.exit(f"docs_edition: {d / MANIFEST} is not a schema-{SCHEMA} manifest for {d.name}")
        on_disk = {str(p.relative_to(d)) for p in d.rglob("*") if p.is_file()} - {MANIFEST}
        if on_disk != set(manifest["files"]):
            extra, missing = sorted(on_disk - set(manifest["files"])), sorted(set(manifest["files"]) - on_disk)
            sys.exit(f"docs_edition: {d.name} files differ from its manifest (extra {extra[:5]}, missing {missing[:5]})")
        for name, digest in manifest["files"].items():
            if sha256((d / name).read_bytes()) != digest:
                sys.exit(f"docs_edition: {d.name}/{name} does not match its manifest digest")
        out.append((d.name, manifest, raw))
    return out


def install(out: Path, root: Path = EDITIONS) -> str:
    """Copy every verified edition into out/docs/TAG/, write out/docs/editions.json, and return
    the `_headers` rules: the edition's own CSP, noindex, immutable caching for files nobody negotiates,
    and a Markdown alternate Link on every page that has one."""
    rules: list[str] = []
    listing = []
    for tag, manifest, raw in editions(root):
        p = prefix(tag)
        target = out / "docs" / tag
        shutil.copytree(root / tag, target)
        listing.append({"tag": tag, "manifest": sha256(raw), "llms": p + "llms.txt", "search": p + "search.json"})
        # Search engines keep sending readers to the current docs; agents and links reach editions.
        rules.append(f"\n{p}*\n  Content-Security-Policy: {manifest['csp']}\n  X-Robots-Tag: noindex\n")
        for ext in ("md", "json", "txt"):
            rules.append(f"\n{p}*.{ext}\n  Cache-Control: public, max-age=31536000, immutable\n")
        for page in manifest["pages"]:
            route = p + page[: -len("index.html")]
            md = markdown_file("/docs/" + route[len(p):]) if route != p else None
            if md and md in manifest["files"]:
                rules.append(f'\n{route}\n  Link: <{p}{md}>; rel="alternate"; type="text/markdown"\n')
    (out / "docs").mkdir(exist_ok=True)
    (out / "docs" / "editions.json").write_text(
        json.dumps({"schema": SCHEMA, "editions": listing}, indent=1) + "\n", encoding="utf-8")
    return "".join(rules)


# ---- Deploy gates -------------------------------------------------------------------------------

def guard(live: str) -> int:
    """No live edition may disappear or change: compare the live listing with this repository."""
    status, _, body = fetch(live + "/docs/editions.json", {"Cache-Control": "no-cache"})
    ours = {tag: sha256(raw) for tag, _, raw in editions()}
    if status != 200:
        sys.exit(f"docs_edition guard: {live}/docs/editions.json answered {status}")
    listed = json.loads(body)["editions"]
    errs = []
    for row in listed:
        if row["tag"] not in ours:
            errs.append(f"{row['tag']} is live but missing here")
        elif ours[row["tag"]] != row["manifest"]:
            errs.append(f"{row['tag']} manifest {ours[row['tag']]} differs from live {row['manifest']}")
    if errs:
        sys.exit("docs_edition guard: a published edition would change:\n  " + "\n  ".join(errs))
    print(f"docs_edition guard: {len(listed)} live editions unchanged; publishing {sorted(set(ours) - {r['tag'] for r in listed}) or 'none new'}")
    return 0


# Scripts Cloudflare injects into HTML for some clients: the Web Analytics beacon (seen from the
# GitHub runners) and /cdn-cgi/ scripts such as bot detection. The site's CSP blocks both.
EDGE_SCRIPTS = (b'src="https://static.cloudflareinsights.com/beacon.min.js', b"/cdn-cgi/")


def edge_injection(served: bytes, frozen: bytes) -> bytes | None:
    """The one chunk an edge inserted into frozen HTML, when served is exactly frozen plus a single
    insertion that loads one of EDGE_SCRIPTS; None for any other difference."""
    head = 0
    limit = min(len(served), len(frozen))
    while head < limit and served[head] == frozen[head]:
        head += 1
    tail = 0
    while tail < limit - head and served[-1 - tail] == frozen[-1 - tail]:
        tail += 1
    inserted = served[head: len(served) - tail]
    if head + tail == len(frozen) and inserted and any(m in inserted for m in EDGE_SCRIPTS):
        return inserted
    return None


def difference(headers, served: bytes, frozen: bytes) -> str:
    """Where served first departs from frozen, with the fields an intermediary would change."""
    at = next((i for i, (x, y) in enumerate(zip(served, frozen)) if x != y), min(len(served), len(frozen)))
    fields = {k: headers.get(k) for k in ("Content-Type", "Content-Encoding", "Content-Length", "cf-cache-status", "Server", "Age")}
    return (f"    {len(served)} served vs {len(frozen)} frozen bytes, first difference at {at}; {fields}\n"
            f"    served {served[max(0, at - 60): at + 240]!r}\n    frozen {frozen[max(0, at - 60): at + 240]!r}")


def verify(live: str, origin: str) -> int:
    """Every edition file is served with its manifest digest by the origin and through the edge;
    an edition page negotiates. The edge may add one logged EDGE_SCRIPTS insertion to HTML."""
    found = editions()
    for tag, manifest, raw in found:
        p = prefix(tag)
        for base in (origin, live):
            status, _, served = fetch(base + p + MANIFEST)
            if status != 200 or served != raw:
                sys.exit(f"docs_edition verify: {base}{p}{MANIFEST} differs from the repository")
        names = sorted(manifest["files"])
        root = EDITIONS / tag
        injected: list[str] = []

        def one(name: str) -> str | None:
            url = p + ("" if name == "index.html" else name[: -len("index.html")] if name.endswith("/index.html") else name)
            for base in (origin, live):
                code, headers, body = fetch(base + url, {"Accept": "text/html"})
                if code == 200 and sha256(body) == manifest["files"][name]:
                    continue
                frozen = (root / name).read_bytes()
                chunk = edge_injection(body, frozen) if base == live and code == 200 and name.endswith(".html") else None
                if chunk is None:
                    return f"{base}{url}: {code}, {sha256(body)} != {manifest['files'][name]}\n" + difference(headers, body, frozen)
                injected.append(f"{url}: +{len(chunk)} bytes {chunk[:160]!r}")
            return None

        with concurrent.futures.ThreadPoolExecutor(8) as pool:
            bad = [e for e in pool.map(one, names) if e]
        if bad:
            sys.exit(f"docs_edition verify: {tag}: {len(bad)} files differ live:\n  " + "\n  ".join(bad[:3]))
        if "language/index.html" in manifest["files"] and "language.md" in manifest["files"]:
            code, headers, body = fetch(live + p + "language/", {"Accept": "text/markdown"})
            if code != 200 or sha256(body) != manifest["files"]["language.md"] or "Accept" not in headers.get("Vary", ""):
                sys.exit(f"docs_edition verify: {p}language/ does not negotiate Markdown with Vary: Accept")
            if headers.get("Cache-Control") != PAGE_CACHE:
                sys.exit(f"docs_edition verify: {p}language/ Markdown carries {headers.get('Cache-Control')!r}, not the page's {PAGE_CACHE!r}")
        print(f"docs_edition verify: {tag}: {len(names)} files match manifest {sha256(raw)} at {origin} and {live}")
        if injected:
            print(f"docs_edition verify: {tag}: the edge added a Cloudflare script to {len(injected)} HTML pages, e.g.\n  "
                  + "\n  ".join(injected[:3]))
    if not found:
        print("docs_edition verify: no editions published")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    pub = sub.add_parser("publish")
    pub.add_argument("--site", type=Path, required=True)
    pub.add_argument("--tag", required=True)
    pub.add_argument("--hirsel-repo", type=Path, required=True)
    pub.add_argument("--server", type=Path)
    pub.add_argument("--hirsel", default=os.environ.get("HIRSEL", shutil.which("hirsel") or "hirsel"))
    sub.add_parser("guard").add_argument("--live", default=LIVE)
    ver = sub.add_parser("verify")
    ver.add_argument("--live", default=LIVE)
    ver.add_argument("--origin", default=FLY_ORIGIN, help="the Fly app, past the edge")
    args = parser.parse_args()
    if args.cmd == "publish":
        return publish(args.site, args.tag, args.hirsel_repo, args.server, args.hirsel)
    if args.cmd == "guard":
        return guard(args.live.rstrip("/"))
    return verify(args.live.rstrip("/"), args.origin.rstrip("/"))


if __name__ == "__main__":
    sys.exit(main())
