"""The profiler viewer at /profiler/: the toolchain's own `hirsel prof` viewer page, byte for byte.

The page is crates/hirsel-prof/src/viewer.html from the --hirsel-repo checkout at the docs ref,
unsubstituted, so it opens blank and reads a timeline from a visitor-picked file (or its built-in
synthetic `#example` sample). Its
own meta policy allows its inline script and style by hash and nothing else; the response sends
that policy plus `frame-ancestors 'none'` in place of the site's, with `no-transform` so the
edge serves the bytes unchanged.
"""

from __future__ import annotations

import base64
import hashlib
import subprocess
from html.parser import HTMLParser
from pathlib import Path

SOURCE = "crates/hirsel-prof/src/viewer.html"
ROUTE = "/profiler/"
FILE = "profiler/index.html"
PLACEHOLDER = "__HIRSEL_TIMELINE_JSON__"
CACHE = "public, max-age=0, must-revalidate, no-transform"
REFERRER = "no-referrer"
TITLE = "Profiler viewer"
SUMMARY = ("Open a timeline written by hirsel prof timeline FILE --json in your browser. "
           "The file is read on this page and never sent anywhere.")

NONE_ONLY = ("default-src", "connect-src", "img-src", "base-uri", "form-action")
HASHED = ("script-src", "style-src")


def read(repo: Path, ref: str) -> bytes:
    """The viewer's bytes at ref: the working tree for main, git for a tag (as site_routes reads docs)."""
    if ref == "main":
        path = repo / SOURCE
        if not path.is_file():
            raise SystemExit(f"site_profiler: {SOURCE} is missing from {repo}")
        return path.read_bytes()
    proc = subprocess.run(["git", "show", f"{ref}:{SOURCE}"], cwd=repo, capture_output=True)
    if proc.returncode != 0:
        raise SystemExit(f"site_profiler: {SOURCE} is missing at {ref} in {repo}")
    return proc.stdout


class _Page(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.policies: list[str] = []
        self.scripts: list[tuple[dict[str, str | None], str]] = []
        self.styles: list[str] = []
        self.fetching: list[str] = []
        self._open: tuple[str, dict[str, str | None]] | None = None
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = dict(attrs)
        if tag == "meta" and (a.get("http-equiv") or "").lower() == "content-security-policy":
            self.policies.append(a.get("content") or "")
        for name in ("src", "srcset", "href", "action", "formaction", "data", "poster", "background", "ping"):
            if name in a and not (name == "href" and (a[name] or "").startswith("#")):
                self.fetching.append(f"<{tag} {name}={a[name]!r}>")
        if tag == "link":
            self.fetching.append(f"<link {a}>")
        if tag in ("script", "style"):
            self._open, self._text = (tag, a), []

    def handle_data(self, data: str) -> None:
        if self._open is not None:
            self._text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if self._open is not None and tag == self._open[0]:
            body = "".join(self._text)
            if tag == "script":
                self.scripts.append((self._open[1], body))
            else:
                self.styles.append(body)
            self._open = None


def _digest(text: str) -> str:
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode("utf-8")).digest()).decode("ascii") + "'"


def directives(policy: str) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for part in policy.split(";"):
        words = part.split()
        if words:
            if words[0].lower() in out:
                raise ValueError(f"directive {words[0]} appears twice")
            out[words[0].lower()] = words[1:]
    return out


def problems(page: bytes) -> list[str]:
    """Why page is not a self-contained, network-free viewer whose own policy allows exactly its
    inline script and style; empty when it is."""
    try:
        text = page.decode("utf-8")
    except UnicodeDecodeError:
        return ["the viewer is not UTF-8"]
    parsed = _Page()
    parsed.feed(text)
    parsed.close()
    errs = [f"the viewer loads {f}" for f in parsed.fetching]
    if len(parsed.policies) != 1:
        return errs + [f"the viewer has {len(parsed.policies)} meta Content-Security-Policy elements, not 1"]
    try:
        d = directives(parsed.policies[0])
    except ValueError as error:
        return errs + [f"the viewer's policy: {error}"]
    for name in NONE_ONLY:
        if d.get(name) != ["'none'"]:
            errs.append(f"the viewer's policy sets {name} {d.get(name)}, not 'none'")
    extra = sorted(set(d) - set(NONE_ONLY) - set(HASHED))
    if extra:
        errs.append(f"the viewer's policy carries directives beyond {NONE_ONLY + HASHED}: {extra}")
    executable = [body for attrs, body in parsed.scripts if attrs.get("type") != "application/json"]
    data = [body for attrs, body in parsed.scripts if attrs.get("type") == "application/json"]
    if any("src" in attrs for attrs, _ in parsed.scripts):
        errs.append("the viewer loads a script by URL")
    for name, bodies in (("script-src", executable), ("style-src", parsed.styles)):
        want = sorted({_digest(b) for b in bodies})
        if sorted(d.get(name, [])) != want or not want:
            errs.append(f"the viewer's {name} {d.get(name)} is not exactly the hashes of its inline elements {want}")
    if data != [PLACEHOLDER]:
        errs.append(f"the viewer's embedded timeline is not the bare {PLACEHOLDER} placeholder")
    return errs


def header_policy(page: bytes) -> str:
    """The response's one Content-Security-Policy: the page's own policy, which cannot set
    frame-ancestors from a meta element, plus `frame-ancestors 'none'`."""
    parsed = _Page()
    parsed.feed(page.decode("utf-8"))
    return parsed.policies[0].rstrip().rstrip(";") + "; frame-ancestors 'none'"


def rule(page: bytes) -> str:
    """The `_headers` rule for the viewer. It follows `/*`, so each field replaces the site's."""
    return (f"\n{ROUTE}\n  Content-Security-Policy: {header_policy(page)}\n"
            f"  Cache-Control: {CACHE}\n  Referrer-Policy: {REFERRER}\n")


def install(out: Path, repo: Path, ref: str) -> None:
    page = read(repo, ref)
    errs = problems(page)
    if errs:
        raise SystemExit(f"site_profiler: {SOURCE} at {ref}:\n  " + "\n  ".join(errs))
    (out / FILE).parent.mkdir(parents=True, exist_ok=True)
    (out / FILE).write_bytes(page)
    with (out / "_headers").open("a", encoding="utf-8") as rules:
        rules.write(rule(page))


def check_built(out: Path, repo: Path, ref: str, rules: list[tuple[str, list[tuple[str, str]]]]) -> list[str]:
    """The built viewer is the checkout's file byte for byte, and only its route carries its
    policy, no-transform cache and referrer fields."""
    built = out / FILE
    if not built.is_file():
        return [f"{out}: missing {FILE}"]
    page = built.read_bytes()
    source = read(repo, ref)
    if page != source:
        return [f"{FILE}: sha256 {hashlib.sha256(page).hexdigest()} != {SOURCE} at {ref} {hashlib.sha256(source).hexdigest()}"]
    errs = [f"{FILE}: {e}" for e in problems(page)]
    if errs:
        return errs
    want = {"content-security-policy": header_policy(page), "cache-control": CACHE, "referrer-policy": REFERRER}
    own = [fields for pattern, fields in rules if pattern == ROUTE]
    if len(own) != 1:
        return errs + [f"_headers has {len(own)} {ROUTE} rules, not 1"]
    got = {name.lower(): value for name, value in own[0]}
    if got != want:
        errs.append(f"_headers {ROUTE} fields {got} != {want}")
    for pattern, fields in rules:
        if pattern != ROUTE and pattern.startswith("/profiler"):
            errs.append(f"_headers rule {pattern} would also apply to the viewer")
    return errs
