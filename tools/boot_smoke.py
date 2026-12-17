#!/usr/bin/env python3
"""Boot the built hirsel-site binary against a generated _site/data/site-data.json and smoke core routes."""

import argparse
import html
import http.client
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import site_profiler


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def fetch(port: int, path: str, headers: dict[str, str] | None = None) -> tuple[int, http.client.HTTPMessage, bytes]:
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        conn.request("GET", path, headers=headers or {})
        response = conn.getresponse()
        body = response.read()
        return response.status, response.headers, body
    finally:
        conn.close()


def wait_ready(proc: subprocess.Popen, port: int, timeout: float = 15.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise AssertionError(f"hirsel-site exited early with code {proc.returncode}")
        try:
            status, _, body = fetch(port, "/healthz")
            if status == 200 and body:
                return
        except (OSError, http.client.HTTPException):
            pass
        time.sleep(0.05)
    raise AssertionError(f"hirsel-site did not become ready on port {port} within {timeout}s")


def verify_routes(port: int, site_data: dict) -> None:
    def expect_html(path: str, status: int = 200) -> tuple[http.client.HTTPMessage, bytes]:
        actual, headers, body = fetch(port, path)
        assert actual == status, f"{path}: expected HTTP {status}, got {actual}"
        assert headers.get_content_type() == "text/html", f"{path}: unexpected Content-Type {headers.get_content_type()!r}"
        assert body and b"<!doctype html>" in body[:64].lower(), f"{path}: empty or non-HTML body"
        return headers, body

    home_headers, home = expect_html("/")
    assert b"<title>" in home and b"Hirsel" in home, "/: missing title or Hirsel text"
    home_csp = home_headers.get_all("Content-Security-Policy", ())
    assert len(home_csp) == 1 and "connect-src 'self';" in home_csp[0], f"/: unexpected CSP {home_csp!r}"
    assert "http://" not in home_csp[0] and "https://" not in home_csp[0], f"/: global CSP names external origin"
    assert b'href="/profiler/"' in home, "/: the footer does not link the profiler viewer"

    tour = site_data["tour"]
    eval_origin = tour["eval_origin"]
    tour_csp = home_csp[0].replace("connect-src 'self';", f"connect-src 'self' {eval_origin};")

    tour_headers, tour_index = expect_html("/tour/")
    assert tour_headers.get_all("Content-Security-Policy", ()) == [tour_csp], "/tour/: unexpected Tour CSP"
    for chapter in tour["chapters"]:
        cid = chapter["id"]
        assert f'href="/tour/{cid}/"'.encode() in tour_index, f"/tour/: missing link to /tour/{cid}/"
        ch_path = f"/tour/{cid}/"
        ch_headers, ch_body = expect_html(ch_path)
        assert ch_headers.get_all("Content-Security-Policy", ()) == [tour_csp], f"{ch_path}: unexpected Tour CSP"
        assert f'data-eval="{eval_origin}/eval"'.encode() in ch_body, f"{ch_path}: missing data-eval attribute"
        title_bytes = html.escape(chapter["title"]).encode()
        assert title_bytes in ch_body or chapter["title"].encode() in ch_body, f"{ch_path}: missing chapter title"

    _, docs_hub = expect_html("/docs/")
    assert b'id="sidebar"' in docs_hub and b'id="content"' in docs_hub, "/docs/: missing sidebar or content"
    _, install = expect_html("/docs/install/")
    assert b"data-im" in install, "/docs/install/: missing install matrix"
    expect_html("/docs/language/")
    expect_html("/docs/places/")
    expect_html("/docs/std/")
    expect_html("/docs/spec/")
    expect_html("/gallery/")
    expect_html("/blog/")
    expect_html("/releases/")

    md_status, md_headers, md_body = fetch(port, "/docs/language/", {"Accept": "text/markdown"})
    assert md_status == 200 and md_headers.get_content_type() == "text/markdown" and md_body, "/docs/language/: markdown negotiation failed"
    assert md_headers.get("Content-Location") == "/primer.md", f"/docs/language/: unexpected Content-Location {md_headers.get('Content-Location')!r}"
    assert "Accept" in [v.strip() for v in (md_headers.get("Vary") or "").split(",")], "/docs/language/: missing Vary: Accept"

    probe_status, probe_headers, probe_body = fetch(port, "/_xray/probe")
    assert probe_status == 200 and probe_headers.get_content_type() == "text/event-stream", "/_xray/probe: unexpected response"
    assert b"datastar-patch-elements" in probe_body, "/_xray/probe: missing Datastar SSE patch"

    nf_headers, nf_body = expect_html("/does-not-exist/", status=404)
    assert nf_headers.get("Cache-Control") == "no-store", "/does-not-exist/: expected Cache-Control: no-store"
    assert b"<title>Page not found | Hirsel</title>" in nf_body, "/does-not-exist/: missing 404 title"


def verify_profiler(port: int, site_dir: Path) -> None:
    """/profiler/ answers with the built viewer's exact bytes under the viewer's own policy alone;
    its other spellings redirect to it."""
    page = (site_dir / site_profiler.FILE).read_bytes()
    for path in ("/profiler/", "/profiler/?probe=1"):
        status, headers, body = fetch(port, path)
        assert status == 200 and body == page, f"{path}: HTTP {status}, {len(body)} bytes differ from {site_profiler.FILE}"
        sent = {name: list(headers.get_all(name, ())) for name in
                ("Content-Type", "Content-Security-Policy", "Cache-Control", "Referrer-Policy", "X-Content-Type-Options", "Content-Encoding")}
        want = {
            "Content-Type": ["text/html; charset=utf-8"],
            "Content-Security-Policy": [site_profiler.header_policy(page)],
            "Cache-Control": [site_profiler.CACHE],
            "Referrer-Policy": [site_profiler.REFERRER],
            "X-Content-Type-Options": ["nosniff"],
            "Content-Encoding": [],
        }
        assert sent == want, f"{path}: fields {sent} != {want}"
    for path in ("/profiler", "/profiler/index.html"):
        status, headers, _ = fetch(port, path)
        assert status == 307 and headers.get("Location") == "/profiler/", f"{path}: HTTP {status} to {headers.get('Location')!r}"


def run_smoke(binary: Path, site_dir: Path) -> None:
    binary = binary.resolve()
    site_dir = site_dir.resolve()
    data_path = site_dir / "data" / "site-data.json"
    if not binary.is_file():
        raise SystemExit(f"boot_smoke: missing binary {binary}")
    if not data_path.is_file():
        raise SystemExit(f"boot_smoke: missing {data_path}")
    site_data = json.loads(data_path.read_text(encoding="utf-8"))

    temp_dir: tempfile.TemporaryDirectory[str] | None = None
    if site_dir.name == "_site":
        workdir = site_dir.parent
    else:
        temp_dir = tempfile.TemporaryDirectory(prefix="hirsel-boot-smoke-")
        workdir = Path(temp_dir.name)
        shutil.copytree(site_dir, workdir / "_site")

    port = free_port()
    env = {k: v for k, v in os.environ.items() if k not in ("RELEASE_CATALOG_PORT", "BUCKET_NAME", "AWS_ENDPOINT_URL_S3")}
    env["PORT"] = str(port)

    try:
        with tempfile.TemporaryFile() as logs:
            proc = subprocess.Popen([str(binary)], cwd=workdir, env=env, stderr=logs, stdout=logs)
            try:
                wait_ready(proc, port)
                verify_routes(port, site_data)
                verify_profiler(port, site_dir)
            except Exception:
                logs.seek(0)
                output = logs.read().decode(errors="replace")
                if output:
                    print(output, file=sys.stderr, end="")
                raise
            finally:
                if proc.poll() is None:
                    proc.send_signal(signal.SIGTERM)
                    try:
                        status = proc.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait(timeout=5)
                        raise AssertionError("hirsel-site did not exit cleanly after SIGTERM")
                else:
                    status = proc.returncode
        assert status == 0, f"hirsel-site exited with {status} on shutdown"
    finally:
        if temp_dir is not None:
            temp_dir.cleanup()

    chapters = len(site_data["tour"]["chapters"])
    docs_count = len(site_data["doc_pages"])
    print(f"boot_smoke: ok (booted against site-data.json with {docs_count} docs pages; verified /, /tour/, {chapters}/{chapters} Tour chapters, docs, gallery, blog, releases, /profiler/, markdown negotiation, xray probe, and 404)")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", type=Path, required=True, help="path to the built hirsel-site binary")
    parser.add_argument("--site", type=Path, required=True, help="path to the built _site directory")
    args = parser.parse_args()
    run_smoke(args.binary, args.site)


if __name__ == "__main__":
    main()
