#!/usr/bin/env python3
"""The install selector on /docs/install/: every build × OS × architecture × method cell, with its
exact command or the reason it is unavailable.

A cell is enabled only when its artifact is verified now and its route was demonstrated:

- Signed channels (`pre`, `canary`) are read from the v2 release catalog. The root-signed key
  authorization, the pointer (selector, validity window, signature) and the record it names
  (digest, signature, class, host inventory) are all verified, and the record's `SHA256SUMS`
  must hash to `sums_sha256` and list each host archive at the record's digest. An absent,
  expired, withdrawn or unverifiable pointer or record leaves its cells unavailable.
- Independently qualified GitHub artifacts (`releases/qualified.json`) are enabled only while
  GitHub's `SHA256SUMS` still lists the committed digests and, for Homebrew, while the tap's
  formula names that tag at those digests.
- The hosted `/install.sh` serves only the tag in `releases/bootstrap-tag`, and only for the
  platform arms in its own bytes. A signed `pre` pointer that moves past it disables the cell
  until a new bootstrap is demonstrated.

Transport failures (other than a 404 for a pointer or record) fail the build: the site never
ships an all-unavailable selector because a fetch timed out.

The signed-statement grammar follows hirsel-lang/hirsel docs/spec/release-statements.md.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from release_channels import IDS, NUMBER, RECORDS, fetch, installer_targets_of
from site_routes import bootstrap_install_command, bootstrap_tag

TAG = re.compile(rf"v{NUMBER}\.{NUMBER}\.{NUMBER}(?:-{IDS})?(?:\+{IDS})?")
TRIPLE = re.compile(r"[a-z0-9_]+(?:-[a-z0-9_]+){2,}")
ETAG = re.compile(r'(?:W/)?"[!#-~]*"')
CATALOG = "https://hirsel.ai/releases/v2"
GITHUB_DOWNLOAD = "https://github.com/hirsel-lang/hirsel/releases/download"
ROLLING_BASE = "https://dl.hirsel.ai/assets"
TAP_FORMULA = "https://raw.githubusercontent.com/hirsel-lang/homebrew-tap/main/Formula/hirsel.rb"
# The offline release root (tools/toolchain-dist/release-trust/root.pub in hirsel-lang/hirsel).
ROOT_PUBLIC_KEY = base64.b64decode("126w/PQiYqK7XBpaJFpTdOKMxgDNhS/2z5m7/QHRi1M=")
ROOT_FINGERPRINT = "d729020554d216a9dfe97c453f186219a44b92a70a1f55c1d982d44a95154a0f"
ENVELOPE_LIMIT = 131072
U64 = (1 << 64) - 1

BUILDS = [("pre", "Pre-release"), ("canary", "Canary")]
OSES = [("macos", "macOS"), ("linux", "Linux"), ("wsl", "Windows (WSL2)")]
ARCHES = [("arm64", "ARM64"), ("x64", "x86-64")]
METHODS = [("shell", "Shell (curl)"), ("brew", "Homebrew"), ("tarball", "Tarball")]
DEFAULTS = {"build": "pre", "os": "linux", "arch": "x64", "method": "tarball"}
HOSTS = {
    ("macos", "arm64"): "aarch64-apple-darwin",
    ("linux", "arm64"): "aarch64-unknown-linux-gnu",
    ("linux", "x64"): "x86_64-unknown-linux-gnu",
    ("wsl", "arm64"): "aarch64-unknown-linux-gnu",
    ("wsl", "x64"): "x86_64-unknown-linux-gnu",
}
HOST_LABELS = {
    "aarch64-apple-darwin": "macOS on Apple Silicon",
    "aarch64-unknown-linux-gnu": "Linux ARM64",
    "x86_64-unknown-linux-gnu": "Linux x86-64",
}
ARCHIVE_PLATFORMS = {
    "x86_64-unknown-linux-gnu": "Linux:x86_64",
    "aarch64-unknown-linux-gnu": "Linux:aarch64|Linux:arm64",
    "aarch64-apple-darwin": "Darwin:arm64",
}
# What a host needs before any route installs on it (the release's own platform floor).
REQUIRES = {
    "aarch64-apple-darwin": "Needs macOS 26 or later. The macOS binaries carry ad-hoc signatures.",
    "aarch64-unknown-linux-gnu": "Needs glibc 2.28 or later (musl is unsupported; uses standard system runtime libraries).",
    "x86_64-unknown-linux-gnu": "Needs x86-64-v2 CPU and glibc 2.28 or later (musl is unsupported; uses standard system runtime libraries).",
}
WSL_PREREQ = "wsl --install -d Ubuntu"
VERSION_CHECK = "hirsel --version"
WSL_STEP = ("In an administrator PowerShell window, install WSL2 with Ubuntu. Restart if prompted, then open "
            "Ubuntu to set up your Linux account.")
WSL_CAVEAT = ("Windows 11 with Ubuntu on WSL2 is pending a desktop smoke test. Keep your project and writable "
              "Store under ~/src in Ubuntu.")


class Unverified(ValueError):
    """A catalog statement that fails the release-statement grammar or its signature."""


# ---- Transport ---------------------------------------------------------------------------------

class Source:
    """Where catalog and artifact bytes come from: the network, or a fixture directory that mirrors
    `/releases/v2/` paths under `catalog/` (used to qualify absent, expired and tampered states)."""

    def __init__(self, fixture: Path | None = None):
        self.fixture = fixture
        self.opener = build_opener(ProxyHandler({}), NoCatalogRedirect())
        self.cached = {}

    def catalog(self, path: str) -> bytes | None:
        if self.fixture is not None:
            p = self.fixture / "catalog" / path
            return p.read_bytes() if p.is_file() else None
        return self.refresh(path, path)

    def refresh(self, path: str, slot: str) -> bytes | None:
        if self.fixture is not None:
            return self.catalog(path)
        # Each slot retains at most one representation, and validators never cross resource URLs.
        cached = self.cached.pop(slot, None)
        validator = cached[1] if cached and cached[0] == path else None
        headers = {"User-Agent": "Hirsel-Site-Release/1", "Cache-Control": "no-cache"}
        if validator:
            headers["If-None-Match"] = validator
        url = f"{CATALOG}/{path}"
        try:
            response = self.opener.open(Request(url, headers=headers), timeout=3)
        except HTTPError as error:
            response = error
        with response:
            if response.geturl() != url:
                raise Unverified("catalog response came from another URL")
            tags = response.headers.get_all("ETag", ())
            etag = tags[0] if len(tags) == 1 and ETAG.fullmatch(tags[0]) else None
            if response.code in (404, 410):
                return None
            if response.code == 304 and validator and etag == validator:
                body = cached[2]
            elif response.code == 200:
                body = response.read(ENVELOPE_LIMIT + 1)
                if len(body) > ENVELOPE_LIMIT:
                    raise Unverified("catalog response exceeds 131072 bytes")
            else:
                raise Unverified(f"catalog returned HTTP {response.code} for {path}")
            if etag:
                self.cached[slot] = (path, etag, body)
            return body

    def url(self, url: str) -> bytes:
        body, _ = fetch(url)
        return body


class NoCatalogRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


# ---- Signed statements -------------------------------------------------------------------------

def strict_json(data: bytes) -> dict:
    def pairs(items):
        out = {}
        for k, v in items:
            if k in out:
                raise Unverified(f"duplicate field {k!r}")
            out[k] = v
        return out
    try:
        value = json.loads(data.decode("utf-8"), object_pairs_hook=pairs)
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise Unverified(f"malformed JSON: {error}") from None
    if not isinstance(value, dict):
        raise Unverified("statement is not an object")
    return value


def exact_fields(obj: dict, fields: set[str], what: str) -> None:
    if set(obj) != fields:
        raise Unverified(f"{what} fields {sorted(obj)} != {sorted(fields)}")


def b64(text, size: int | None, what: str) -> bytes:
    if not isinstance(text, str):
        raise Unverified(f"{what} is not a string")
    try:
        raw = base64.b64decode(text, validate=True)
    except binascii.Error:
        raise Unverified(f"{what} is not canonical base64") from None
    if base64.b64encode(raw).decode("ascii") != text or (size is not None and len(raw) != size):
        raise Unverified(f"{what} is not canonical base64 of the right length")
    return raw


def u64(value, what: str, positive: bool = False) -> int:
    if type(value) is not int or not 0 <= value <= U64 or (positive and value == 0):
        raise Unverified(f"{what} is not a{' positive' if positive else 'n'} unsigned 64-bit integer")
    return value


def hex64(value, what: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", value):
        raise Unverified(f"{what} is not 64 hexadecimal digits")
    return value.lower()


def open_envelope(data: bytes, domain: bytes, keys: dict[str, list[tuple[str, str]]] | None,
                  covers) -> tuple[dict, bytes]:
    """Verify an envelope and return (payload object, original payload bytes). `keys` maps key IDs
    to their (role, scope) grants; None means the root itself signs."""
    if len(data) > ENVELOPE_LIMIT:
        raise Unverified("envelope exceeds 131072 bytes")
    env = strict_json(data)
    exact_fields(env, {"key_id", "payload", "signature"}, "envelope")
    key_id = hex64(env["key_id"], "key_id")
    payload = b64(env["payload"], None, "payload")
    signature = b64(env["signature"], 64, "signature")
    if keys is None:
        if key_id != ROOT_FINGERPRINT:
            raise Unverified("key authorization is not signed by the release root")
        public = ROOT_PUBLIC_KEY
    else:
        grant = keys.get(key_id)
        if grant is None:
            raise Unverified(f"key {key_id[:12]} is not authorized")
        public, grants = grant
        if not any(covers(role, scope) for role, scope in grants):
            raise Unverified(f"key {key_id[:12]} holds no grant for this statement")
    try:
        Ed25519PublicKey.from_public_bytes(public).verify(signature, domain + b"\0" + payload)
    except InvalidSignature:
        raise Unverified("signature does not verify") from None
    return strict_json(payload), payload


def verify_keys(data: bytes) -> dict:
    body, _ = open_envelope(data, b"hirsel.release.keys.v2", None, None)
    exact_fields(body, {"schema", "sequence", "keys"}, "key authorization")
    if body["schema"] != 2:
        raise Unverified("unsupported key authorization schema")
    u64(body["sequence"], "sequence", positive=True)
    if not isinstance(body["keys"], list):
        raise Unverified("keys is not an array")
    keys: dict[str, tuple[bytes, list[tuple[str, str]]]] = {}
    seen = set()
    for grant in body["keys"]:
        if not isinstance(grant, dict):
            raise Unverified("grant is not an object")
        exact_fields(grant, {"public_key", "role", "scope"}, "grant")
        public = b64(grant["public_key"], 32, "public_key")
        role, scope = grant["role"], grant["scope"]
        if role not in ("record", "pointer") or not isinstance(scope, str):
            raise Unverified("grant role or scope is malformed")
        if public == ROOT_PUBLIC_KEY or (public, role, scope) in seen:
            raise Unverified("duplicate grant or delegation to the root")
        seen.add((public, role, scope))
        key_id = hashlib.sha256(public).hexdigest()
        keys.setdefault(key_id, (public, []))[1].append((role, scope))
    return keys


def tag_class(tag: str) -> str:
    pre = tag.split("+", 1)[0].partition("-")[2]
    if not pre:
        return "stable"
    first = pre.split(".", 1)[0]
    return first if first in ("canary", "nightly") else "pre"


def pointer_covers(selector: str):
    def covers(role: str, scope: str) -> bool:
        if role != "pointer":
            return False
        if scope in ("*", selector):
            return True
        series = re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", selector)
        if scope == "channel-and-series":
            return selector in ("stable", "pre", "latest") or bool(series)
        return scope == "commit" and selector.startswith("commit:")
    return covers


def record_covers(tag: str):
    def covers(role: str, scope: str) -> bool:
        return role == "record" and scope in ("*", tag, tag_class(tag))
    return covers


def verify_pointer(data: bytes, keys, selector: str, now: int) -> dict:
    body, _ = open_envelope(data, b"hirsel.release.pointer.v2", keys, pointer_covers(selector))
    exact_fields(body, {"schema", "sequence", "valid_from", "expires", "selector", "tag", "record_sha256"},
                 "pointer")
    tag = body["tag"]
    if body["schema"] != 2 or body["selector"] != selector or not isinstance(tag, str) or not TAG.fullmatch(tag):
        raise Unverified("pointer schema, selector or tag is wrong")
    classes = ("stable", "pre") if selector == "latest" else (selector,)
    if tag_class(tag) not in classes:
        raise Unverified("pointer schema, selector or tag is wrong")
    u64(body["sequence"], "sequence", positive=True)
    valid_from = u64(body["valid_from"], "valid_from")
    expires = u64(body["expires"], "expires")
    hex64(body["record_sha256"], "record_sha256")
    if not valid_from <= now:
        raise Unverified("pointer is not yet valid")
    if not now < expires:
        raise Unverified("pointer expired")
    return body


def verify_record(data: bytes, keys, tag: str, digest: str) -> dict:
    body, payload = open_envelope(data, b"hirsel.release.record.v2", keys, record_covers(tag))
    if hashlib.sha256(payload).hexdigest() != digest.lower():
        raise Unverified("record digest differs from the pointer")
    exact_fields(body, {"schema", "tag", "commit", "class", "published_at", "sums_sha256", "hosts"}, "record")
    # Published records carry schema 2; the spec names 3 for new canary and pre records.
    if body["schema"] not in (2, 3) or body["tag"] != tag or body["class"] != tag_class(tag):
        raise Unverified("record schema, tag or class is wrong")
    if not isinstance(body["commit"], str) or not re.fullmatch(r"[0-9a-f]{40}", body["commit"]):
        raise Unverified("record commit is malformed")
    u64(body["published_at"], "published_at", positive=True)
    hex64(body["sums_sha256"], "sums_sha256")
    hosts = body["hosts"]
    if not isinstance(hosts, list) or not hosts:
        raise Unverified("record has no hosts")
    triples = set()
    for host in hosts:
        if not isinstance(host, dict):
            raise Unverified("host is not an object")
        exact_fields(host, {"host", "name", "size", "sha256", "targets", "assets"}, "host")
        triple = host["host"]
        if (not isinstance(triple, str) or not TRIPLE.fullmatch(triple) or triple in triples
                or host["name"] != f"hirsel-{tag}-{triple}.tar.gz"):
            raise Unverified(f"host {triple!r} is duplicated or misnamed")
        triples.add(triple)
        u64(host["size"], "size", positive=True)
        hex64(host["sha256"], "sha256")
        targets = host["targets"]
        if (not isinstance(targets, list) or any(not isinstance(t, str) or not TRIPLE.fullmatch(t) for t in targets)
                or len(targets) != len(set(targets)) or triple not in targets):
            raise Unverified(f"host {triple} has malformed targets")
        if not isinstance(host["assets"], list):
            raise Unverified("assets is not an array")
        for asset in host["assets"]:
            if not isinstance(asset, dict):
                raise Unverified("asset is not an object")
            exact_fields(asset, {"role", "name", "host", "sha256"}, "asset")
            if asset["host"] != triple:
                raise Unverified("asset names another host")
            hex64(asset["sha256"], "asset sha256")
    if tag_class(tag) in ("canary", "nightly") and triples != {"x86_64-unknown-linux-gnu", "aarch64-unknown-linux-gnu"}:
        raise Unverified("a rolling record must carry exactly the two Linux hosts")
    return body


def parse_sums(data: bytes) -> dict[str, str]:
    if not data.endswith(b"\n"):
        raise Unverified("SHA256SUMS is truncated")
    rows: dict[str, str] = {}
    for line in data.decode("ascii").splitlines():
        row = re.fullmatch(r"([0-9a-fA-F]{64}) [ *]([0-9A-Za-z.+_-]+)", line)
        if not row or row[2] in rows:
            raise Unverified(f"invalid or duplicate SHA256SUMS row {line!r}")
        rows[row[2]] = row[1].lower()
    return rows


# ---- Resolution --------------------------------------------------------------------------------

@dataclass
class Channel:
    selector: str
    tag: str = ""
    record: dict | None = None
    expires: int = 0
    base: str = ""
    reason: str = ""

    def host(self, triple: str) -> dict | None:
        if self.record is None:
            return None
        return next((h for h in self.record["hosts"] if h["host"] == triple), None)


def asset_base(tag: str) -> str:
    return f"{ROLLING_BASE if tag_class(tag) in ('canary', 'nightly') else GITHUB_DOWNLOAD}/{quote(tag, safe='')}"


class LiveCatalog:
    """Revalidate the root grants, pointer and named tag on every observation."""

    def __init__(self, source=None, now=time.time):
        self.source = Source() if source is None else source
        self.now = now
        self.accepted = {}

    def read(self, selector: str) -> Channel:
        return self.read_many(selector)[0]

    def read_many(self, *selectors: str) -> list[Channel]:
        try:
            raw = self.source.catalog("keys.json")
            if raw is None:
                raise Unverified("catalog publishes no signing keys")
            keys = verify_keys(raw)
            channels = self.source.catalog("channels.json") if any(
                selector in ("stable", "pre", "latest") for selector in selectors
            ) else None
            tagged = strict_json(channels) if channels is not None else {}
        except (OSError, ValueError, RecursionError) as error:
            return [Channel(selector, reason=str(error)) for selector in selectors]
        return [self._read(selector, keys, tagged) for selector in selectors]

    def _read(self, selector: str, keys, tagged: dict) -> Channel:
        if selector not in ("stable", "pre", "latest", "canary", "nightly"):
            return Channel(selector, reason="unknown release channel")
        try:
            if selector in ("stable", "pre", "latest"):
                envelope = tagged.get(selector)
                raw = json.dumps(envelope).encode() if envelope is not None else None
            else:
                raw = self.source.catalog(f"rolling/{selector}.json")
            if raw is None:
                return Channel(selector, reason=f"no {selector} release is published")
            pointer = verify_pointer(raw, keys, selector, int(self.now()))
            accepted = self.accepted.get(selector)
            if accepted and (pointer["sequence"] < accepted["sequence"]
                             or pointer["sequence"] == accepted["sequence"] and pointer != accepted):
                raise Unverified("pointer sequence did not advance")
            tag = pointer["tag"]
            rec_raw = self.source.refresh(f"tags/{quote(tag, safe='')}.json", f"record:{selector}")
            if rec_raw is None:
                return Channel(selector, tag=tag, reason=f"{tag} is withdrawn from the release catalog")
            record = verify_record(rec_raw, keys, tag, pointer["record_sha256"])
            if not pointer["valid_from"] <= int(self.now()) < pointer["expires"]:
                raise Unverified("pointer expired during refresh")
            self.accepted[selector] = pointer
            return Channel(selector, tag=tag, record=record, expires=pointer["expires"], base=asset_base(tag))
        except (OSError, ValueError, RecursionError) as error:
            return Channel(selector, reason=f"the signed {selector} channel is unavailable ({error})")


def verify_published_sums(src: Source, channel: Channel) -> Channel:
    if channel.record is None:
        return channel
    try:
        sums = src.url(f"{channel.base}/SHA256SUMS")
        if hashlib.sha256(sums).hexdigest() != channel.record["sums_sha256"]:
            raise Unverified("published SHA256SUMS differs from the record")
        rows = parse_sums(sums)
        for host in channel.record["hosts"]:
            if rows.get(host["name"]) != host["sha256"].lower():
                raise Unverified(f"SHA256SUMS does not list {host['name']} at the record's digest")
    except (OSError, ValueError) as error:
        return Channel(channel.selector, tag=channel.tag, reason=f"the signed {channel.tag} record failed verification ({error})")
    return channel


@dataclass
class Qualified:
    tag: str
    archives: dict[str, str]
    reason: str = ""
    homebrew: dict[str, str] | None = None
    homebrew_reason: str = ""


def resolve_qualified(src: Source) -> Qualified:
    spec = json.loads((RECORDS / "qualified.json").read_text(encoding="utf-8"))
    tag, archives = spec["tag"], spec["archives"]
    q = Qualified(tag, {})
    rows = parse_sums(src.url(f"{GITHUB_DOWNLOAD}/{quote(tag, safe='')}/SHA256SUMS"))
    for host, digest in archives.items():
        if rows.get(f"hirsel-{tag}-{host}.tar.gz") == digest:
            q.archives[host] = digest
        else:
            q.reason = f"GitHub's {tag} SHA256SUMS no longer lists the qualified {host} archive"
    formula = src.url(TAP_FORMULA).decode("utf-8")
    version = re.search(r'^\s*version "([^"]+)"', formula, re.M)
    pairs = re.findall(r'url "([^"]+)"\s*\n\s*sha256 "([0-9a-f]{64})"', formula)
    brew = {}
    for url, digest in pairs:
        for host in spec["homebrew"]:
            if url == f"{GITHUB_DOWNLOAD}/{tag}/hirsel-{tag}-{host}.tar.gz" and q.archives.get(host) == digest:
                brew[host] = digest
    if not version or f"v{version[1]}" != tag:
        q.homebrew_reason = f"the Homebrew tap no longer selects the qualified {tag}"
    elif set(brew) != set(spec["homebrew"]):
        q.homebrew_reason = f"the Homebrew tap's {tag} archives differ from the qualified digests"
    else:
        q.homebrew = brew
    return q


# ---- Commands ----------------------------------------------------------------------------------

BREW_COMMAND = "brew install hirsel-lang/tap/hirsel"
# What each route leaves on PATH, as observed in the qualification sessions.
SHELL_NOTE = ('The installer adds Hirsel to your shell profile. Open a new terminal, or run `. "$HOME/.hirsel/env"`, '
              "before the check.")
BREW_NOTE = "Homebrew puts `hirsel` on `PATH`. The check works in the same terminal."
TARBALL_NOTE = ("The archive is checked against `SHA256SUMS` and `PATH` is set for this terminal only. To keep it, add "
                "`export PATH=\"$HOME/.local/opt/hirsel-{tag}:$PATH\"` to your shell profile.")


def archive_install_command(tag: str, hosts: list[str], base: str | None = None, *, sums_sha256: str = "") -> str:
    cases = "\n".join(f"        {ARCHIVE_PLATFORMS[host]}) target={host} ;;" for host in hosts)
    base_expr = (base or GITHUB_DOWNLOAD + "/$tag").replace(tag, "$tag")
    digest_check = (f"    printf '%s  SHA256SUMS\\n' '{sums_sha256}' > inventory.sha256\n"
                    if sums_sha256 else "")
    if digest_check:
        digest_check += ("    if command -v sha256sum >/dev/null 2>&1; then\n"
                         "        sha256sum --strict -c inventory.sha256\n"
                         "    else\n"
                         "        shasum -a 256 -c inventory.sha256\n"
                         "    fi\n")
    return f"""tag={tag}
install_dir="$HOME/.local/opt/hirsel-$tag"

(
    set -eu
    case "$(uname -s):$(uname -m)" in
{cases}
        *) printf 'No archive for this platform\\n' >&2; exit 1 ;;
    esac
    archive="hirsel-$tag-$target.tar.gz"
    base="{base_expr}"
    downloads=$(mktemp -d)
    trap 'rm -rf "$downloads"' 0
    cd "$downloads"
    curl -fsSLO "$base/SHA256SUMS"
{digest_check}    curl -fsSLO "$base/$archive"
    awk -v file="$archive" '$2 == file {{ print; count++ }} END {{ if (count != 1) exit 1 }}' \\
        SHA256SUMS > archive.sha256
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum --strict -c archive.sha256
    else
        shasum -a 256 -c archive.sha256
    fi
    mkdir -p "$(dirname "$install_dir")"
    mkdir "$install_dir"
    tar -xzf "$archive" -C "$install_dir"
) && export PATH="$install_dir:$PATH"
"""


# ---- The matrix --------------------------------------------------------------------------------

def iso(ts: int) -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts))


def day(ts: int) -> str:
    return time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(ts))


def cell(build, os_, arch, method, **kw) -> dict:
    base = {
        "build": build, "os": os_, "arch": arch, "method": method, "available": False, "tag": "",
        "command": "", "check": VERSION_CHECK, "expect": "", "source": "", "digest": "", "reason": "",
        "note": "", "valid_until": "", "valid_until_label": "", "expired_reason": "",
    }
    base.update(kw)
    base["label"] = " · ".join(dict(rows)[key] for rows, key in
                               ((BUILDS, build), (OSES, os_), (ARCHES, arch), (METHODS, method)))
    if base["available"]:
        base["command"] = base["command"].rstrip("\n")
        base["expect"] = f"hirsel {base['tag'][1:]}"
        base["note"] = f"{REQUIRES[HOSTS[(os_, arch)]]} {base['note']}"
    if base["valid_until"]:
        base["expired_reason"] = (f"The signed {build} pointer for {base['tag']} expired at "
                                  f"{base['valid_until_label']}. This page lists the next build once it is rebuilt.")
    return base


def build_cells(pre: Channel, canary: Channel, qualified: Qualified, bootstrap: str,
                hosted_targets: set[str]) -> list[dict]:
    cells = []
    for build, _ in BUILDS:
        for os_, _ in OSES:
            for arch, _ in ARCHES:
                triple = HOSTS.get((os_, arch))
                for method, _ in METHODS:
                    args = (build, os_, arch, method)
                    if triple is None:
                        cells.append(cell(*args, reason="Hirsel publishes no macOS build for Intel Macs. "
                                          "macOS builds target Apple Silicon only."))
                        continue
                    label = HOST_LABELS[triple]
                    if build == "pre":
                        cells.append(pre_cell(args, triple, label, pre, qualified, bootstrap, hosted_targets))
                    else:
                        cells.append(canary_cell(args, triple, label, canary, qualified.tag))
    return cells


def pre_cell(args, triple, label, pre: Channel, q: Qualified, bootstrap, hosted_targets) -> dict:
    method = args[3]
    if method == "shell":
        if pre.record is None:
            return cell(*args, reason=f"No signed prerelease was available at qualification time: {pre.reason}.")
        if pre.tag != bootstrap:
            return cell(*args, reason=f"The signed pre channel names {pre.tag}, but the hosted installer "
                        f"serves only {bootstrap}.")
        host = pre.host(triple)
        if host is None or triple not in hosted_targets:
            return cell(*args, reason=f"The hosted {bootstrap} installer has no {label} build. "
                        "Use Homebrew or the tarball." if triple.endswith("linux-gnu") else
                        f"The hosted {bootstrap} installer has no {label} build.")
        return cell(*args, available=True, tag=pre.tag, command=bootstrap_install_command(pre.tag),
                    source=f"Hosted /install.sh · exact bootstrap {bootstrap}",
                    digest=host["sha256"], note=SHELL_NOTE)
    if method == "brew":
        if not triple.endswith("linux-gnu"):
            return cell(*args, reason="The Hirsel Homebrew tap is Linux-only. Use the shell installer on macOS.")
        if q.homebrew is None or triple not in q.homebrew:
            return cell(*args, reason=f"Homebrew is unavailable: {q.homebrew_reason or 'no qualified archive'}.")
        return cell(*args, available=True, tag=q.tag, command=BREW_COMMAND,
                    source=f"Homebrew tap formula {q.tag[1:]} · GitHub {q.tag} archive, checksum-qualified",
                    digest=q.homebrew[triple], note=BREW_NOTE)
    # tarball: the newest qualified GitHub archive, else the signed pre record's archive.
    if triple in q.archives:
        return cell(*args, available=True, tag=q.tag, command=archive_install_command(q.tag, [triple]),
                    source=f"GitHub {q.tag} release archive, checksum-qualified (independent of the signed "
                    f"pre channel)", digest=q.archives[triple], note=TARBALL_NOTE.format(tag=q.tag))
    host = pre.host(triple)
    if host is not None:
        return cell(*args, available=True, tag=pre.tag, command=archive_install_command(pre.tag, [triple]),
                    source=f"GitHub {pre.tag} archive · verified signed record", digest=host["sha256"],
                    note=TARBALL_NOTE.format(tag=pre.tag))
    return cell(*args, reason=f"No verified pre-release archive exists for {label}.")


def canary_cell(args, triple, label, canary: Channel, installer_tag) -> dict:
    method = args[3]
    if canary.record is None:
        return cell(*args, reason=f"Canary is unavailable: {canary.reason}.")
    host = canary.host(triple)
    if host is None:
        return cell(*args, reason=f"Canary builds publish Linux x86-64 and ARM64 only. {canary.tag} has no "
                    f"{label} build.")
    if method == "brew":
        return cell(*args, reason="The Homebrew tap carries tagged releases only, not canary builds.")
    if method == "shell":
        # Demonstrated 2026-12-04 on both Linux arms: `install.sh --channel canary` from the qualified tag
        # exits with "IntegrityFailure: unsupported record schema or qualification evidence".
        return cell(*args, reason=f"The {installer_tag} installer refuses the published canary record "
                    "(unsupported record schema). Use the tarball.")
    return cell(*args, available=True, tag=canary.tag,
                command=archive_install_command(canary.tag, [triple], canary.base),
                source=f"dl.hirsel.ai {canary.tag} archive · verified signed record", digest=host["sha256"],
                note=TARBALL_NOTE.format(tag=canary.tag),
                valid_until=iso(canary.expires), valid_until_label=day(canary.expires))


def sentence(reason: str) -> str:
    return (reason if re.match(r"v[0-9]", reason) else reason[:1].upper() + reason[1:]) + "."


def gaps(pre: Channel, canary: Channel, q: Qualified) -> list[dict]:
    """Release targets a reader might expect that are not available, one line each."""
    out = []
    if "aarch64-apple-darwin" not in q.archives:
        fallback = (f"macOS installs {pre.tag} from the signed channel." if pre.host("aarch64-apple-darwin")
                    else "No verified macOS build exists for this tag; Apple Silicon users can use the legacy v0.4.2-pre standalone workflow.")
        out.append({"build": "Pre-release", "target": f"macOS · GitHub {q.tag}",
                    "reason": f"The {q.tag} macOS build is pending qualification. {fallback}"})
    if pre.record is not None and pre.host("aarch64-unknown-linux-gnu") is None:
        out.append({"build": "Pre-release", "target": f"Linux ARM64 · signed {pre.tag}",
                    "reason": f"The signed {pre.tag} release has no Linux ARM64 build, so the hosted installer "
                    f"cannot install it. Homebrew and the tarball install {q.tag}."})
    if pre.record is None:
        out.append({"build": "Pre-release", "target": "Signed pre channel", "reason": sentence(pre.reason)})
    if canary.record is None:
        out.append({"build": "Canary", "target": "All targets", "reason": sentence(canary.reason)})
    else:
        out.append({"build": "Canary", "target": "macOS",
                    "reason": f"Canary builds carry Linux hosts only. {canary.tag} has no macOS build."})
    return out


EDITORS = [
    {"label": "VS Code Marketplace", "sub": "hirsel.hirsel",
     "href": "https://marketplace.visualstudio.com/items?itemName=hirsel.hirsel"},
    {"label": "Open VSX", "sub": "Cursor · VSCodium",
     "href": "https://open-vsx.org/extension/hirsel/hirsel"},
    {"label": "hirsel-0.1.0.vsix", "sub": "editor-v0.1.0",
     "href": f"{GITHUB_DOWNLOAD}/editor-v0.1.0/hirsel-0.1.0.vsix"},
]


def choices() -> list[dict]:
    out = []
    for dim, rows in (("build", BUILDS), ("os", OSES), ("arch", ARCHES), ("method", METHODS)):
        for key, label in rows:
            out.append({"dim": dim, "key": key, "label": label,
                        "alt_label": "Apple Silicon (ARM64)" if (dim, key) == ("arch", "arm64") else "",
                        "checked": DEFAULTS[dim] == key})
    return out


def build_matrix(hosted_installer: str, now: int | None = None, fixture: Path | None = None) -> dict:
    """The selector's data. `hosted_installer` is the text of the /install.sh the site serves."""
    now = int(time.time()) if now is None else now
    src = Source(fixture)
    bootstrap = bootstrap_tag()
    pre, canary = (verify_published_sums(src, channel) for channel in
                   LiveCatalog(src, now=lambda: now).read_many("pre", "canary"))
    q = resolve_qualified(src)
    cells = build_cells(pre, canary, q, bootstrap, installer_targets_of(hosted_installer))
    for ch in (pre, canary):
        print(f"install_matrix: {ch.selector} → {ch.tag or '-'} {'verified' if ch.record else ch.reason}")
    return {
        "choices": choices(),
        "cells": cells,
        "gaps": gaps(pre, canary, q),
        "wsl_prereq": WSL_PREREQ,
        "wsl_step": WSL_STEP,
        "wsl_caveat": WSL_CAVEAT,
        "resolved_at": iso(now),
        "resolved_label": day(now),
        "editors": EDITORS,
    }


def tag_number(tag: str) -> tuple[int, int, int]:
    m = re.match(r"v(\d+)\.(\d+)\.(\d+)", tag)
    return (int(m[1]), int(m[2]), int(m[3])) if m else (0, 0, 0)


def routes_phrase(cells: list[dict]) -> str:
    """'the Linux x86-64 and Linux ARM64 tarballs': the hosts and methods of these cells, in words."""
    words = {"tarball": ("tarball", "tarballs"), "brew": ("Homebrew install", "Homebrew installs"),
             "shell": ("hosted installer", "hosted installers")}
    parts = []
    for method, _ in METHODS:
        hosts = [HOST_LABELS[HOSTS[(c["os"], c["arch"])]] for c in cells if c["method"] == method]
        hosts = list(dict.fromkeys(hosts))
        if hosts:
            one, many = words[method]
            parts.append(f"{' and '.join(hosts)} {many if len(hosts) > 1 else one}")
    return "the " + "; and the ".join(parts) if parts else ""


def prose(matrix: dict, release_tag: str) -> dict[str, str]:
    """The install guide's sentences that depend on which selector cells are enabled right now."""
    live = [c for c in matrix["cells"] if c["build"] == "pre" and c["available"] and c["os"] != "wsl"]
    tags = sorted({c["tag"] for c in live}, key=tag_number, reverse=True)
    if tags:
        today = "; ".join(f"`{tag}` from {routes_phrase([c for c in live if c['tag'] == tag])}" for tag in tags)
        project = f"Works with any release the selector above installs. Today that is {today}."
    else:
        project = "Works with any installed release. The selector above has no enabled pre-release route right now."
    place_cells = [c for c in live if tag_number(c["tag"]) >= tag_number(release_tag)]
    place = (f" ({routes_phrase(place_cells)} today)" if place_cells
             else ", which no route in the selector above installs yet")
    shell = [c for c in matrix["cells"] if c["build"] == "pre" and c["method"] == "shell" and c["os"] != "wsl"]
    shell_note = ""
    if shell and not any(c["available"] for c in shell):
        default = next((c for c in shell if (c["os"], c["arch"]) == (DEFAULTS["os"], DEFAULTS["arch"])), shell[0])
        shell_note = f" The selector above disables this route right now. {default['reason']}"
    return {"project_routes": project, "place_routes": place, "shell_note": shell_note}


def markdown(matrix: dict) -> str:
    """The selector as Markdown, for the guide's alternate: every enabled command, then the gaps."""
    labels = {(c["dim"], c["key"]): c["label"] for c in matrix["choices"]}
    out = [f"Commands verified against the signed release catalog and GitHub on {matrix['resolved_label']}."]
    for build, build_label in BUILDS:
        out.append(f"\n### {build_label}\n")
        for os_, _ in OSES:
            if os_ == "wsl":
                continue
            for arch, _ in ARCHES:
                rows = [c for c in matrix["cells"] if (c["build"], c["os"], c["arch"]) == (build, os_, arch)
                        and c["available"]]
                if not rows:
                    continue
                host = HOST_LABELS[HOSTS[(os_, arch)]]
                out.append(f"#### {host}\n")
                for c in rows:
                    until = f" Valid until {c['valid_until_label']}." if c["valid_until"] else ""
                    out.append(f"{labels[('method', c['method'])]}: {c['source']}. Installs `{c['tag']}`."
                               f"{until}\n\n```sh\n{c['command']}\n```\n\n{c['note']} Then `{c['check']}` "
                               f"prints `{c['expect']}` on its first line, followed by the toolchain's provenance digests.\n")
    out.append("\n### Windows (WSL2)\n")
    out.append(f"{WSL_STEP}\n\n```powershell\n{matrix['wsl_prereq']}\n```\n\n"
               f"Then run the Linux command for your architecture in the Ubuntu shell. {WSL_CAVEAT}\n")
    out.append("\n### Not available\n")
    out.extend(f"- {g['build']}, {g['target']}: {g['reason']}" for g in matrix["gaps"])
    out.append("\n### Editors\n")
    out.extend(f"- [{e['label']}]({e['href']}) ({e['sub']})" for e in matrix["editors"])
    return "\n".join(out) + "\n"
