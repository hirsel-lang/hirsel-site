#!/usr/bin/env python3
"""Fetch and verify the install script pinned by the site."""

import argparse
import base64
import hashlib
import json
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


def installer_targets_of(install_sh):
    """The host triples an installer script selects (its `target=` arms)."""
    return set(re.findall(r"^\s*target=([A-Za-z0-9_.-]+)\s*$", install_sh, re.M))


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

    v2_channels_raw, _ = fetch(f"{LIVE}/releases/v2/channels.json")
    v2_channels = json.loads(v2_channels_raw)
    v2_latest = v2_channels.get("latest")
    if not isinstance(v2_latest, dict) or not isinstance(v2_latest.get("payload"), str):
        raise ValueError("/releases/v2/channels.json missing signed latest pointer")
    v2_payload = json.loads(base64.b64decode(v2_latest["payload"]))
    v2_tag = v2_payload.get("tag")
    if not isinstance(v2_tag, str) or not v2_tag:
        raise ValueError("/releases/v2/channels.json latest payload missing tag")

    v2_keys_raw, _ = fetch(f"{LIVE}/releases/v2/keys.json")
    v2_keys = json.loads(v2_keys_raw)
    if not isinstance(v2_keys.get("payload"), str) or not isinstance(v2_keys.get("signature"), str):
        raise ValueError("/releases/v2/keys.json missing signed envelope")

    v1_channels_raw, _ = fetch(f"{LIVE}/releases/v1/channels.json")
    v1_channels = json.loads(v1_channels_raw)
    v1_tag = (v1_channels.get("latest") or {}).get("tag")
    if v1_tag != v2_tag:
        raise ValueError(f"release catalog mismatch: /releases/v1/channels.json has {v1_tag!r}, /releases/v2/channels.json has {v2_tag!r}")

    history = json.loads((RECORDS / "history.json").read_text(encoding="utf-8"))
    for row in history:
        if row.get("record"):
            tag = row["tag"]
            rec_raw, _ = fetch(f"{LIVE}/releases/v2/tags/{quote(tag, safe='')}.json")
            rec = json.loads(rec_raw)
            if not isinstance(rec.get("payload"), str) or not isinstance(rec.get("signature"), str):
                raise ValueError(f"/releases/v2/tags/{tag}.json missing signed envelope")
    print(f"HTTPS verified /releases/v2/ catalog ({v2_tag}, v1/v2 aligned)")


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
