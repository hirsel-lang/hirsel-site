#!/usr/bin/env python3
"""Build the deployed site directory (--out):
  - static assets from site/ (CSS, JS, fonts, icons, .well-known, _headers)
  - release install.sh (checked against SUPPORTED_TARGETS)
  - the /docs/install/ selector, resolved by tools/install_matrix.py against the signed release
    catalog (or --catalog-fixture DIR at --now SECONDS, to qualify absent and expired states)
  - agent Markdown/XML documents via tools/site_sync.py
  - the `hirsel prof` viewer at /profiler/, byte for byte from the docs ref, via tools/site_profiler.py
  - the immutable tag editions in editions/ at /docs/<tag>/, verified against their manifests by
    tools/docs_edition.py, /docs/editions.json, and /docs/search.json (the current docs' index)
  - typed JSON content bundle (_site/data/site-data.json), search index (_site/search-index.json),
    images, diagrams, and gallery Wasm SDKs built from pinned upstream repos via tools/site_data.py

The profiler viewer is the one HTML file emitted here — the Hirsel server pre-renders every
other page at startup via hirsel.ai/html + hirsel.ai/datastar Rocket v1.0.5.

Usage: tools/build_site.py --hirsel-repo PATH --installer INSTALL_SH [--out _site] [--release-tag TAG] [--hirsel BIN]
                           [--catalog-fixture DIR] [--now SECONDS]
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import docs_edition
import site_profiler
from install_matrix import build_matrix
from release_channels import RECORDS, etag, installer_targets_of
from site_data import PLAY_ORIGINS

TOOLS = Path(__file__).resolve().parent
SITE = TOOLS.parent / "site"
SUPPORTED_TARGETS = {"x86_64-unknown-linux-gnu", "aarch64-apple-darwin"}


def write_cache_validators(out: Path) -> None:
    paths = {
        "search-index.json": ("/search-index.json",),
        "docs/search.json": ("/docs/search.json",),
        ".well-known/hirsel-registry.json": ("/.well-known/hirsel-registry.json",),
        "install.sh": ("/install.sh",),
    }
    bootstrap_tag = (RECORDS / "bootstrap-tag").read_text().strip()
    with (out / "_headers").open("a", encoding="utf-8") as rules:
        for name, urls in paths.items():
            validator = etag((out / name).read_bytes())
            for url in urls:
                rules.write(f"\n{url}\n  ETag: {validator}\n")
                if name == "install.sh":
                    rules.write(f"  X-Hirsel-Bootstrap-Tag: {bootstrap_tag}\n")


def latest_release_tag(repo: Path) -> str:
    tags = subprocess.run(
        ["git", "tag", "--list", "v*", "--sort=-v:refname"],
        cwd=repo, capture_output=True, text=True, check=True,
    ).stdout.split()
    return tags[0] if tags else "main"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--hirsel-repo", type=Path, default=os.environ.get("HIRSEL_REPO"))
    parser.add_argument("--installer", type=Path, required=True, metavar="INSTALL_SH")
    parser.add_argument("--out", type=Path, default=Path("_site"))
    parser.add_argument("--release-tag", metavar="TAG", help="docs git ref (default: main)")
    parser.add_argument("--hirsel", default=os.environ.get("HIRSEL", shutil.which("hirsel") or "hirsel"))
    parser.add_argument("--catalog-fixture", type=Path, metavar="DIR",
                        help="read the release catalog from DIR/catalog/ instead of hirsel.ai")
    parser.add_argument("--now", type=int, metavar="SECONDS", help="the Unix time the catalog is verified at")
    parser.add_argument("--gallery-cache", type=Path, default=Path(os.environ.get("HIRSEL_GALLERY_CACHE", "/tmp/hirsel-gallery-cache")))
    parser.add_argument("--play-origin", choices=PLAY_ORIGINS, default=PLAY_ORIGINS[0],
                        help="the Tour evaluator origin; pass the local play/ host for a local build")
    args = parser.parse_args()
    if args.hirsel_repo is None:
        parser.error("pass --hirsel-repo or set HIRSEL_REPO")
    repo = args.hirsel_repo.resolve()
    os.environ["HIRSEL_REPO"] = str(repo)
    ref = args.release_tag or "main"

    subprocess.run([sys.executable, str(TOOLS / "site_checks.py"), "--check"], check=True)
    subprocess.run([sys.executable, str(TOOLS / "site_data.py"), "--check"], check=True)
    if (SITE / "install.sh").exists():
        sys.exit("build_site: site/install.sh must not exist; the installer comes from --installer")
    for generated in ("gallery", "blog", "diagrams"):
        if (SITE / generated).exists():
            sys.exit(f"build_site: site/{generated}/ must not exist")

    install_sh = args.installer.read_text(encoding="utf-8")
    targets = installer_targets_of(install_sh)
    if targets != SUPPORTED_TARGETS:
        sys.exit(f"build_site: installer targets {sorted(targets)} != {sorted(SUPPORTED_TARGETS)}")

    print(f"build_site: docs from {repo} at {ref}", file=sys.stderr)
    out = args.out
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(SITE, out)
    shutil.copyfile(args.installer, out / "install.sh")
    with tempfile.TemporaryDirectory(prefix="install-matrix-") as temp:
        matrix = Path(temp) / "install-matrix.json"
        matrix.write_text(json.dumps(build_matrix(install_sh, args.now, args.catalog_fixture)), encoding="utf-8")
        subprocess.run([sys.executable, str(TOOLS / "site_sync.py"), "--ref", ref, "--out-dir", str(out),
                        "--install-matrix", str(matrix)], check=True)
        subprocess.run([
            sys.executable, str(TOOLS / "site_data.py"),
            "--out-dir", str(out),
            "--install-matrix", str(matrix),
            "--release-tag", ref,
            "--hirsel", args.hirsel,
            "--gallery-cache", str(args.gallery_cache),
            "--play-origin", args.play_origin,
        ], check=True)
    if args.play_origin != PLAY_ORIGINS[0]:
        # A local build's Tour rules name the local evaluator; the server sends the same value.
        rules = (out / "_headers").read_text(encoding="utf-8")
        (out / "_headers").write_text(rules.replace(f"connect-src 'self' {PLAY_ORIGINS[0]};",
                                                    f"connect-src 'self' {args.play_origin};"), encoding="utf-8")
    edition_rules = docs_edition.install(out)
    with (out / "_headers").open("a", encoding="utf-8") as rules:
        rules.write(edition_rules)
    site_profiler.install(out, repo, ref)
    shutil.copyfile(out / "search-index.json", out / "docs" / "search.json")
    write_cache_validators(out)
    subprocess.run([
        sys.executable, str(TOOLS / "site_checks.py"),
        "--check-built", str(out),
        "--hirsel-repo", str(repo),
        "--hirsel", args.hirsel,
    ], check=True)


if __name__ == "__main__":
    main()
