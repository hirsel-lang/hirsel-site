#!/usr/bin/env python3
"""Fetch and verify the install script pinned by the site."""

import argparse
import hashlib
from pathlib import Path
import re
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

REPO = "hirsel-lang/hirsel"
ROOT = Path(__file__).resolve().parents[1]
RECORDS = ROOT / "releases"
LIVE = "https://hirsel.ai"
NUMBER = r"(?:0|[1-9][0-9]*)"
IDS = r"[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*"
LIMIT = 1 << 20


class HttpsRedirect(HTTPRedirectHandler):
    max_redirections = 5

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise ValueError("refusing a redirect away from HTTPS")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url):
    request = Request(url, headers={"User-Agent": "Hirsel-Site-Release/1", "Cache-Control": "no-cache"})
    with build_opener(HttpsRedirect).open(request, timeout=30) as response:
        body = response.read(LIMIT + 1)
        if len(body) > LIMIT:
            raise ValueError(f"response exceeds {LIMIT} bytes")
        return body, response.headers


def sha(data):
    return hashlib.sha256(data).hexdigest()


def etag(content):
    return f'"{sha(content)}"'


def verified_installer(tag):
    match = re.fullmatch(rf"v{NUMBER}\.{NUMBER}\.{NUMBER}(?:-({IDS}))?(?:\+{IDS})?", tag)
    pre = (match[1] or "").split(".") if match else []
    if not match or pre[0] == "dispatch" or any(p.isdigit() and len(p) > 1 and p[0] == "0" for p in pre):
        raise ValueError(f"invalid bootstrap tag {tag!r}")
    source = f"https://github.com/{REPO}/releases/download/{quote(tag, safe='')}"
    sums, _ = fetch(source + "/SHA256SUMS")
    checksums = {}
    if not sums.endswith(b"\n"):
        raise ValueError("SHA256SUMS is truncated")
    for line in sums.decode("ascii").splitlines():
        row = re.fullmatch(r"([a-fA-F0-9]{64}) [ *]([0-9A-Za-z.+_-]+)", line)
        if not row or row[2] in checksums:
            raise ValueError(f"invalid or duplicate SHA256SUMS row {line!r}")
        checksums[row[2]] = row[1].lower()
    script, _ = fetch(source + "/install.sh")
    if checksums.get("install.sh") != sha(script):
        raise ValueError(f"{tag} installer differs from its checksum")
    return script


def verify_live(bootstrap):
    installed, headers = fetch(f"{LIVE}/install.sh")
    if headers.get("X-Hirsel-Bootstrap-Tag") != bootstrap or installed != verified_installer(bootstrap):
        raise ValueError("served installer differs from its pinned bootstrap release")
    print(f"HTTPS verified /install.sh ({bootstrap})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    installer = commands.add_parser("fetch-installer")
    installer.add_argument("bootstrap")
    installer.add_argument("output", type=Path)
    live = commands.add_parser("verify-live")
    live.add_argument("bootstrap")
    args = parser.parse_args()
    if args.command == "fetch-installer":
        args.output.write_bytes(verified_installer(args.bootstrap))
    else:
        verify_live(args.bootstrap)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(f"release_channels: {error}")
