#!/usr/bin/env python3
"""Verify release evidence, generate the site catalog, and check the deployed bytes."""

import argparse
import hashlib
from contextlib import contextmanager
from dataclasses import dataclass
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

REPO = "hirsel-lang/hirsel"
LIVE = "https://hirsel.ai"
TARGETS = ("x86_64-unknown-linux-gnu", "aarch64-apple-darwin")
CATALOG = "releases/v1/channels.json"
CACHE_CONTROL = "public, max-age=60, s-maxage=60"
IMMUTABLE = "public, max-age=31536000, immutable"
V2 = "releases/v2"
KEYS = f"{V2}/keys.json"
CHANNELS = f"{V2}/channels.json"
FLOATING = ("stable", "latest", "pre")
STATE = "pointers.json"
SEQUENCE_HEADER = "X-Hirsel-Catalog-Sequence"
ENVELOPE_LIMIT = 128 << 10
POINTER_LIFETIME = 30 * 24 * 60 * 60
ROOT = Path(__file__).resolve().parents[1]
RECORDS = ROOT / "releases"
HEX = r"[0-9a-f]{64}"
NUMBER = r"(?:0|[1-9][0-9]*)"
IDS = r"[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*"


def tag_key(tag):
    match = re.fullmatch(rf"v({NUMBER})\.({NUMBER})\.({NUMBER})(?:-({IDS}))?(?:\+{IDS})?", tag)
    if not match:
        raise ValueError(f"invalid release tag {tag!r}")
    pre = match[4].split(".") if match[4] else []
    if pre and pre[0] == "dispatch":
        raise ValueError(f"dispatch build {tag}")
    identifiers = []
    for part in pre:
        if part.isdigit():
            if len(part) > 1 and part[0] == "0":
                raise ValueError(f"leading zero in {tag}")
            identifiers.append((0, int(part)))
        else:
            identifiers.append((1, part))
    return (*map(int, match.groups()[:3]), not pre, identifiers, tag)


class HttpsRedirect(HTTPRedirectHandler):
    max_redirections = 5

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise ValueError("refusing a redirect away from HTTPS")
        followed = super().redirect_request(req, fp, code, msg, headers, newurl)
        if followed is not None:
            followed.method = req.get_method()
        return followed


def fetch(url, limit, headers=None, *, method="GET"):
    request = Request(url, headers={"User-Agent": "Hirsel-Site-Release/1", **(headers or {})}, method=method)
    with build_opener(HttpsRedirect).open(request, timeout=30) as response:
        body = response.read(limit + 1)
        if len(body) > limit:
            raise ValueError(f"response exceeds {limit} bytes")
        return body, response.headers


def release_asset(tag, name, limit=1 << 20):
    return fetch(asset_url(tag, name), limit)[0]


def asset_url(tag, name):
    return f"https://github.com/{REPO}/releases/download/{quote(tag, safe='')}/{quote(name, safe='')}"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def exact_sums(body):
    assets = {}
    if not body.endswith(b"\n"):
        raise ValueError("SHA256SUMS is truncated")
    for line in body.decode("ascii").splitlines():
        match = re.fullmatch(r"([a-fA-F0-9]{64}) [ *]([0-9A-Za-z.+_-]+)", line)
        if not match or match[2] in assets:
            raise ValueError(f"invalid or duplicate SHA256SUMS row {line!r}")
        assets[match[2]] = match[1].lower()
    return assets


def encode(row):
    return (json.dumps(row, separators=(",", ":")) + "\n").encode()


@dataclass(frozen=True)
class Release:
    path: Path
    record: dict
    digest: str

    def exact_paths(self):
        return (f"{V2}/tags/{self.record['tag']}.json", f"{V2}/records/{self.digest}.json")


class Verifier:
    def __init__(self, records, tool, signer=None):
        self.tool = Path(tool).resolve()
        self.signer = signer
        self.root = records / "trust" / "root.pub"
        self.keys = records / "trust" / "keys.json"

    def run(self, command, *args):
        return subprocess.check_output([self.tool, command, self.root, self.keys, *args])

    def record(self, tag, path):
        result = json.loads(self.run("inspect-record", tag, path))
        return Release(path, result["record"], result["record_sha256"])

    def pointer(self, selector, issued, previous, envelope, release):
        with NamedTemporaryFile() as wire:
            wire.write(envelope.encode())
            wire.flush()
            return json.loads(self.run("verify-pointer", selector, str(issued), str(previous), wire.name, release.path))

    def sign(self, selector, issued, previous, release, key):
        payload = dict(schema=2, sequence=previous + 1, valid_from=issued, expires=issued + POINTER_LIFETIME,
                       selector=selector, tag=release.record["tag"], record_sha256=release.digest)
        with NamedTemporaryFile() as wire:
            wire.write(encode(payload))
            wire.flush()
            return subprocess.check_output([
                self.signer, "pointer", "--tool", self.tool, "--key", key, "--selector", selector,
                "--now", str(issued), "--previous", str(previous), "--payload", wire.name, "--record", release.path,
            ]).decode()


def select(releases, *, commits=False):
    winners = dict.fromkeys(FLOATING)
    for tag in sorted(releases, key=tag_key):
        release = releases[tag]
        major, minor, _, stable, _, _ = tag_key(tag)
        winners["latest"] = release
        winners["stable" if stable else "pre"] = release
        if stable:
            winners[f"{major}.{minor}"] = release
        if commits:
            winners[f"commit:{release.record['commit']}"] = release
    return winners


def catalog(releases):
    def projection(release):
        return None if release is None else {key: release.record[key] for key in ("tag", "sums_sha256")}

    winners = select(releases)
    if winners["latest"] is None:
        raise ValueError("no qualified releases")
    return encode(dict(v=1, stable=projection(winners["stable"]), latest=projection(winners["latest"])))


def pointer_path(selector):
    if selector.startswith("commit:"):
        commit = selector.removeprefix("commit:")
        return f"{V2}/commits/{commit[:2]}/{commit}.json"
    return f"{V2}/series/{selector}.json"


def verify_snapshot(releases, state, verifier):
    sequence, issued, accepted, pointers = (state[name] for name in ("sequence", "issued", "accepted", "pointers"))
    promoted = {tag: releases[tag] for tag in accepted}
    if sequence == 0 and issued == 0 and not pointers:
        if accepted != ["v0.4.2-pre"]:
            raise ValueError("only the historical release can initialize the catalog")
        return
    if sequence <= 0 or issued <= 0:
        raise ValueError("invalid pointer checkpoint")
    chosen = select(promoted, commits=any(selector.startswith("commit:") for selector in pointers))
    if chosen.keys() != pointers.keys() or not promoted:
        raise ValueError("pointer selectors differ from accepted records")
    for selector, release in chosen.items():
        wire = pointers[selector]
        if release is None:
            if wire is not None:
                raise ValueError(f"{selector} must be null until an eligible release is accepted")
        elif wire is None:
            raise ValueError(f"missing signed pointer for {selector}")
        else:
            checked = verifier.pointer(selector, issued, sequence - 1, wire, release)
            if checked["sequence"] != sequence or checked["valid_from"] != issued:
                raise ValueError(f"{selector} differs from the promotion checkpoint")


def load(records, verifier):
    releases = {}
    for path in sorted((records / "signed").glob("*.json")):
        tag_key(path.stem)
        releases[path.stem] = verifier.record(path.stem, path)
    state = json.loads((records / STATE).read_bytes())
    verify_snapshot(releases, state, verifier)
    return releases, state


def render(records, verifier):
    releases, state = load(records, verifier)
    files = {CATALOG: (catalog({tag: releases[tag] for tag in state["accepted"]}), CACHE_CONTROL),
             KEYS: (verifier.keys.read_bytes(), CACHE_CONTROL)}
    for release in releases.values():
        tag, digest = release.exact_paths()
        wire = release.path.read_bytes()
        files[tag] = wire, CACHE_CONTROL
        files[digest] = wire, IMMUTABLE
    pointers = state["pointers"]
    if pointers:
        members = [json.dumps(name).encode() + b":" + (pointers[name] or "null").encode() for name in FLOATING]
        files[CHANNELS] = b"{" + b",".join(members) + b"}\n", CACHE_CONTROL
        for name in pointers.keys() - set(FLOATING):
            files[pointer_path(name)] = (pointers[name] + "\n").encode(), CACHE_CONTROL
    return files, state["sequence"]


def etag(content):
    return f'"{sha(content)}"'


def matches_etag(headers, content):
    return headers.get("ETag", "").removeprefix("W/") == etag(content)


def populate(output, records, bootstrap, tool):
    tag_key(bootstrap)
    files, sequence = render(records, Verifier(records, tool))
    with (output / "_headers").open("a") as rules:
        for name, (content, cache) in files.items():
            path = output / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
            rules.write(f"\n/{name}\n  Cache-Control: {cache}\n  ETag: {etag(content)}\n")
            if name == CHANNELS:
                rules.write(f"  {SEQUENCE_HEADER}: {sequence}\n")
        rules.write(f"\n/install.sh\n  X-Hirsel-Bootstrap-Tag: {bootstrap}\n")


def verified_installer(tag):
    tag_key(tag)
    sums = exact_sums(release_asset(tag, "SHA256SUMS"))
    script = release_asset(tag, "install.sh")
    if sums.get("install.sh") != sha(script):
        raise ValueError(f"{tag} installer differs from its checksum")
    return script


def verify_live_file(path, expected, cache, *, sequence=None):
    content, headers = fetch(f"{LIVE}/{quote(path, safe='/')}", len(expected), {"Cache-Control": "no-cache"})
    if (content != expected or headers.get_content_type() != "application/json"
            or not matches_etag(headers, expected) or headers.get("Cache-Control") != cache
            or sequence is not None and headers.get(SEQUENCE_HEADER) != str(sequence)):
        raise ValueError(f"served /{path} differs from the expected bytes or headers")


def verify_forward(records, verifier):
    files, sequence = render(records, verifier)
    try:
        body, headers = fetch(f"{LIVE}/{CHANNELS}", 1 << 20, {"Cache-Control": "no-cache"})
    except HTTPError as error:
        if error.code == 404 and sequence <= 1:
            return
        raise
    header = headers.get(SEQUENCE_HEADER, "")
    if not re.fullmatch(r"[1-9][0-9]{0,19}", header):
        raise ValueError("live channel catalog lacks a valid pointer sequence")
    live_sequence = int(header)
    if sequence < live_sequence:
        raise ValueError(f"refusing to lower the live pointer sequence {live_sequence} to {sequence}")
    if sequence == live_sequence and (body != files[CHANNELS][0] or not matches_etag(headers, body)):
        raise ValueError(f"refusing to replace the live pointer snapshot at sequence {live_sequence}")


def verify_live(records, bootstrap, verifier):
    files, sequence = render(records, verifier)
    for path, (wire, cache) in files.items():
        verify_live_file(path, wire, cache, sequence=sequence if path == CHANNELS else None)
    installed, headers = fetch(f"{LIVE}/install.sh", 1 << 20, {"Cache-Control": "no-cache"})
    if headers.get("X-Hirsel-Bootstrap-Tag") != bootstrap or installed != verified_installer(bootstrap):
        raise ValueError("served installer differs from its pinned bootstrap release")
    print(f"HTTPS verified {len(files)} catalog files and /install.sh ({bootstrap})")


def verify_assets(release):
    row = release.record
    tag = row["tag"]
    sums = release_asset(tag, "SHA256SUMS")
    if sha(sums) != row["sums_sha256"]:
        raise ValueError(f"{tag} published checksums differ from the signed record")
    inventory = exact_sums(sums)
    for host in row["hosts"]:
        for asset in [host, *host["assets"]]:
            name = asset["name"]
            if inventory.get(name) != asset["sha256"]:
                raise ValueError(f"{tag} checksum mismatch for {name}")
            _, headers = fetch(asset_url(tag, name), 0, method="HEAD")
            if "size" in asset and headers.get("Content-Length") != str(asset["size"]):
                raise ValueError(f"{tag} upload is incomplete for {name}")


def require_hosts(release):
    if not set(TARGETS) <= {host["host"] for host in release.record["hosts"]}:
        raise ValueError(f"{release.record['tag']} lacks a qualified host archive")


@contextmanager
def locked(records):
    fd = os.open(records, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def write_atomic(path, body):
    with NamedTemporaryFile(dir=path.parent, delete=False) as pending:
        temp = Path(pending.name)
        try:
            pending.write(body)
            pending.flush()
            os.fsync(pending.fileno())
            temp.replace(path)
            directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        finally:
            temp.unlink(missing_ok=True)


def stage(records, verifier, tag, source):
    tag_key(tag)
    with locked(records):
        with source.open("rb") as envelope:
            body = envelope.read(ENVELOPE_LIMIT + 1)
        if len(body) > ENVELOPE_LIMIT:
            raise ValueError("release envelope exceeds the verifier limit")
        with NamedTemporaryFile() as wire:
            wire.write(body)
            wire.flush()
            release = verifier.record(tag, Path(wire.name))
        require_hosts(release)
        path = records / "signed" / f"{tag}.json"
        if path.exists():
            if path.read_bytes() != body:
                raise ValueError(f"refusing to replace accepted release record {tag}")
            return
        verify_assets(release)
        write_atomic(path, body)


def promote(records, verifier, tag, key, commits):
    with locked(records):
        releases, state = load(records, verifier)
        accepted = {name: releases[name] for name in state["accepted"]}
        before = state["sequence"]
        if tag is not None:
            if tag not in releases:
                raise ValueError(f"{tag} has no verified staged record")
            release = releases[tag]
            require_hosts(release)
            if before:
                candidate = accepted | {tag: release}
                if (release.record["published_at"] <= max(row.record["published_at"] for row in accepted.values())
                        or release not in select(candidate).values()):
                    raise ValueError(f"out of order promotion for {tag}")
                accepted = candidate
            elif tag not in accepted:
                raise ValueError("publish the initialized historical channels first")
            verify_assets(release)
            exact_tag, digest = release.exact_paths()
            body = release.path.read_bytes()
            verify_live_file(exact_tag, body, CACHE_CONTROL)
            verify_live_file(digest, body, IMMUTABLE)
        elif before == 0:
            raise ValueError("publish the initialized historical channels first")
        issued = int(time.time())
        if issued < state["issued"]:
            raise ValueError("signing clock precedes the accepted pointer checkpoint")
        commits = commits or any(name.startswith("commit:") for name in state["pointers"])
        snapshot = dict(sequence=before + 1, issued=issued, accepted=list(accepted), pointers={
            name: None if release is None else verifier.sign(name, issued, before, release, key)
            for name, release in select(accepted, commits=commits).items()
        })
        verify_snapshot(accepted, snapshot, verifier)
        write_atomic(records / STATE, encode(snapshot))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tool", default=os.environ.get("HIRSEL_RELEASE_TOOL"))
    commands = parser.add_subparsers(dest="command", required=True)
    staged = commands.add_parser("stage")
    staged.add_argument("tag")
    staged.add_argument("envelope", type=Path)
    promotion = commands.add_parser("promote")
    choice = promotion.add_mutually_exclusive_group(required=True)
    choice.add_argument("tag", nargs="?")
    choice.add_argument("--renew", action="store_true")
    promotion.add_argument("--sign-release", type=Path, required=True)
    promotion.add_argument("--key", type=Path, required=True)
    promotion.add_argument("--commit-pointers", action="store_true",
                           help="sign commit shards with a commit-capable pointer grant")
    installer = commands.add_parser("fetch-installer")
    installer.add_argument("bootstrap")
    installer.add_argument("output", type=Path)
    commands.add_parser("verify-forward")
    live = commands.add_parser("verify-live")
    live.add_argument("bootstrap")
    args = parser.parse_args()
    if args.command == "fetch-installer":
        args.output.write_bytes(verified_installer(args.bootstrap))
        return
    if not args.tool:
        parser.error("pass --tool or set HIRSEL_RELEASE_TOOL to the hirsel-release binary")
    verifier = Verifier(RECORDS, args.tool, getattr(args, "sign_release", None))
    if args.command == "stage":
        stage(RECORDS, verifier, args.tag, args.envelope)
    elif args.command == "promote":
        promote(RECORDS, verifier, args.tag, args.key, args.commit_pointers)
    elif args.command == "verify-forward":
        verify_forward(RECORDS, verifier)
    else:
        verify_live(RECORDS, args.bootstrap, verifier)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(f"release_channels: {error}")
