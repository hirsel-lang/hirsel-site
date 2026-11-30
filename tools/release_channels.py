#!/usr/bin/env python3
"""Verify release evidence, generate the site catalog, and check the deployed bytes."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zipfile import ZipFile

REPO = "hirsel-lang/hirsel"
LIVE = "https://hirsel.ai"
VALIDATION_JOBS = {
    "x86_64-unknown-linux-gnu": "linux",
    "aarch64-apple-darwin": "darwin",
    "aarch64-unknown-linux-gnu": "linux-arm64",
}
TARGETS = tuple(VALIDATION_JOBS)
CATALOG = "releases/v1/channels.json"
CACHE_CONTROL = "public, max-age=60, s-maxage=60"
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
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, limit, headers=None):
    request = Request(url, headers=headers or {})
    with build_opener(HttpsRedirect).open(request, timeout=30) as response:
        body = response.read(limit + 1)
        if len(body) > limit:
            raise ValueError(f"response exceeds {limit} bytes")
        return body, response.headers


def release_asset(tag, name, limit=1 << 20):
    return fetch(f"https://github.com/{REPO}/releases/download/{quote(tag, safe='')}/{name}", limit)[0]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"]))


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


def release_jobs(tag, commit, run, historical):
    run_data = api(f"actions/runs/{run}")
    workflow = run_data["path"].split("@", 1)[0]
    if run_data["status"] != "completed":
        raise ValueError(f"validation run {run} is still active")
    if workflow == ".github/workflows/release.yml":
        if run_data["head_sha"] != commit or run_data["head_branch"] != tag:
            raise ValueError(f"release run {run} refers to a different tag or commit")
        jobs = api(f"actions/runs/{run}/attempts/{run_data['run_attempt']}/jobs?per_page=100")["jobs"]
        wanted = {host: f"validate / {job}" for host, job in VALIDATION_JOBS.items()}
        if historical and not any(job["name"] == wanted[TARGETS[0]] for job in jobs):
            wanted = {TARGETS[0]: "smoke (ubuntu:24.04)", TARGETS[1]: "smoke-darwin"}
    elif not historical and workflow == ".github/workflows/release-validate.yml":
        jobs = api(f"actions/runs/{run}/attempts/{run_data['run_attempt']}/jobs?per_page=100")["jobs"]
        wanted = VALIDATION_JOBS
    else:
        raise ValueError(f"unexpected qualification workflow: {workflow}")
    passed = {host: job["id"] for host, name in wanted.items()
              for job in jobs if job["name"] == name and job["conclusion"] == "success"}
    evidence = None if historical else qualification_artifact(tag, run, run_data["run_attempt"])
    return passed, evidence


def qualification_artifact(tag, run, attempt):
    name = f"qualified-{tag}-attempt-{attempt}"
    artifacts = api(f"actions/runs/{run}/artifacts?per_page=100")["artifacts"]
    matches = [artifact for artifact in artifacts if artifact["name"] == name and not artifact["expired"]]
    if len(matches) != 1 or matches[0]["size_in_bytes"] > 64 << 10:
        raise ValueError(f"validation run {run} lacks its exact-tag qualification artifact")
    endpoint = f"repos/{REPO}/actions/artifacts/{matches[0]['id']}/zip"
    zipped = subprocess.check_output(["gh", "api", endpoint])
    with ZipFile(io.BytesIO(zipped)) as archive:
        if archive.namelist() != ["qualified.json"] or archive.getinfo("qualified.json").file_size > 16 << 10:
            raise ValueError(f"unexpected qualification artifact inventory for run {run}")
        return json.loads(archive.read("qualified.json"))


def record(tag, run, historical):
    key = tag_key(tag)
    release = api(f"releases/tags/{quote(tag, safe='')}")
    if (release["tag_name"] != tag or release["draft"] or not release["published_at"]
            or release["prerelease"] == key[3]):
        raise ValueError(f"{tag} is not a published release with matching prerelease designation")
    commit = api(f"commits/{quote(tag, safe='')}")["sha"]
    jobs, evidence = release_jobs(tag, commit, run, historical)
    published = {asset["name"]: asset["digest"] for asset in release["assets"] if asset["state"] == "uploaded"}
    if len(published) != len(release["assets"]):
        raise ValueError(f"{tag} has incomplete or duplicate assets")
    sums = release_asset(tag, "SHA256SUMS")
    sums_hash = sha(sums)
    verified = exact_sums(sums)
    if published.get("SHA256SUMS") != f"sha256:{sums_hash}":
        raise ValueError(f"{tag} has invalid sums or a missing installer")
    expected = {"install.sh"} if not historical or "install.sh" in verified else set()
    profiles = {name for name in published if re.fullmatch(rf"{HEX}\.(?:profdata|fdata)", name)}
    hosts = {}
    for host in TARGETS:
        archive = f"hirsel-{tag}-{host}.tar.gz"
        fixture = f"hirsel-fixtures-{tag}-{host}.tar.gz"
        worker = f"hirsel-install-{host}"
        if historical and archive not in verified:
            continue
        if host not in jobs or archive not in verified:
            raise ValueError(f"{tag} has no validated archive for {host}")
        expected.add(archive)
        hosts[host] = {"archive_sha256": verified[archive], "validation_job": jobs[host]}
        for name in (fixture, worker):
            if not historical or name in verified:
                expected.add(name)
    linux_hosts = sum(host.endswith("-linux-gnu") for host in hosts)
    if (not hosts or set(verified) != expected or set(published) != expected | profiles | {"SHA256SUMS", "install.sh"}
            or profiles and {name.rsplit(".", 1)[1] for name in profiles} != {"profdata", "fdata"}
            or not historical and any(sum(name.endswith(suffix) for name in profiles) != linux_hosts
                                      for suffix in (".profdata", ".fdata"))):
        raise ValueError(f"{tag} has unsupported release inventory")
    if not historical and evidence != dict(v=1, tag=tag, sums_sha256=sums_hash, managed=True,
                                           hosts={name: row["archive_sha256"] for name, row in hosts.items()}):
        raise ValueError(f"{tag} published assets differ from the host validation receipts")
    for name, digest in verified.items():
        if published.get(name) != f"sha256:{digest}":
            raise ValueError(f"{tag} digest disagreement for {name}")
    if f"sha256:{sha(release_asset(tag, 'install.sh'))}" != published.get("install.sh"):
        raise ValueError(f"{tag} installer differs from its checksum")
    return dict(tag=tag, commit=commit, sums_sha256=sums_hash, hosts=hosts, validation_run=run)


def write_record(path, data):
    if path.exists():
        if json.loads(path.read_text()) != data:
            raise ValueError(f"refusing to replace accepted release record {path.name}")
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    pending = path.with_suffix(".pending")
    pending.write_text(json.dumps(data, indent=2) + "\n")
    pending.replace(path)


def catalog(records):
    qualified = []
    for path in records.glob("*.json"):
        row = json.loads(path.read_text())
        tag = row["tag"]
        if (path.stem != tag or not re.fullmatch(HEX, row["sums_sha256"])
                or not row["hosts"] or not set(row["hosts"]) <= set(TARGETS)
                or not re.fullmatch(r"[0-9a-f]{40}", row["commit"])
                or not isinstance(row["validation_run"], int)
                or any(not re.fullmatch(HEX, host["archive_sha256"])
                       or not isinstance(host["validation_job"], int) for host in row["hosts"].values())):
            raise ValueError(f"invalid accepted release record: {path.name}")
        qualified.append((tag_key(tag), dict(tag=tag, sums_sha256=row["sums_sha256"])))
    if not qualified:
        raise ValueError("no qualified releases")
    stable = max((item for item in qualified if item[0][3]), default=(None, None))[1]
    return (json.dumps(dict(v=1, stable=stable, latest=max(qualified)[1]), separators=(",", ":")) + "\n").encode()


def populate(output, records, bootstrap):
    tag_key(bootstrap)
    content = catalog(records)
    channel = output / CATALOG
    channel.parent.mkdir(parents=True, exist_ok=True)
    channel.write_bytes(content)
    with (output / "_headers").open("a") as rules:
        rules.write(f'\n/{CATALOG}\n  Cache-Control: {CACHE_CONTROL}\n  ETag: "{sha(content)}"\n'
                    f"\n/install.sh\n  X-Hirsel-Bootstrap-Tag: {bootstrap}\n")


def verified_installer(tag):
    tag_key(tag)
    sums = exact_sums(release_asset(tag, "SHA256SUMS"))
    script = release_asset(tag, "install.sh")
    if sums.get("install.sh") != sha(script):
        raise ValueError(f"{tag} installer differs from its checksum")
    return script


def verify_live(records, bootstrap):
    expected = catalog(records)
    content, headers = fetch(f"{LIVE}/{CATALOG}", 16 << 10, {"Cache-Control": "no-cache"})
    if (content != expected or headers.get_content_type() != "application/json"
            or headers.get("ETag") != f'"{sha(content)}"'
            or headers.get("Cache-Control") != CACHE_CONTROL):
        raise ValueError("served channel catalog differs from the qualified records or headers")
    installed, headers = fetch(f"{LIVE}/install.sh", 1 << 20, {"Cache-Control": "no-cache"})
    if headers.get("X-Hirsel-Bootstrap-Tag") != bootstrap or installed != verified_installer(bootstrap):
        raise ValueError("served installer differs from its pinned bootstrap release")
    print(f"HTTPS verified /{CATALOG} ({sha(content)}) and /install.sh ({sha(installed)}, {bootstrap})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    accept = commands.add_parser("record")
    accept.add_argument("tag")
    accept.add_argument("run", type=int)
    accept.add_argument("--historical", action="store_true")
    installer = commands.add_parser("fetch-installer")
    installer.add_argument("bootstrap")
    installer.add_argument("output", type=Path)
    live = commands.add_parser("verify-live")
    live.add_argument("bootstrap")
    args = parser.parse_args()
    if args.command == "record":
        tag_key(args.tag)
        write_record(RECORDS / f"{args.tag}.json", record(args.tag, args.run, args.historical))
    elif args.command == "fetch-installer":
        args.output.write_bytes(verified_installer(args.bootstrap))
    else:
        verify_live(RECORDS, args.bootstrap)


if __name__ == "__main__":
    main()
