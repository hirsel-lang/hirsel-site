#!/usr/bin/env python3
"""Verify the deployed docs, browser search assets and public release panel."""

import argparse
import hashlib
import json
import re
import secrets
import subprocess
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import site_profiler
from docs_edition import FLY_ORIGIN
from install_matrix import LiveCatalog
from release_channels import LIVE, RECORDS


def smoke(base):
    history = json.loads((RECORDS / "history.json").read_text(encoding="utf-8"))
    release = history[0]
    tag = release["tag"]
    bootstrap = (RECORDS / "bootstrap-tag").read_text(encoding="utf-8").strip()
    qualified = json.loads((RECORDS / "qualified.json").read_text(encoding="utf-8"))["tag"]

    def get(path, status=200):
        req = Request(base + path, headers={"User-Agent": "Hirsel-Site-Deploy/1", "Cache-Control": "no-cache"})
        try:
            response = urlopen(req, timeout=30)
        except HTTPError as error:
            response = error
        with response:
            assert response.code == status, f"{path} returned {response.code}, expected {status}"
            return response.headers, response.read()

    headers, events = get("/_ds/release?ch=pre")
    assert headers.get_content_type() == "text/event-stream"
    assert b"datastar-patch-elements" in events
    channel = LiveCatalog().read("pre")
    if channel.record is None:
        assert b"No verified release is available" in events
    else:
        for host in channel.record["hosts"]:
            assert host["name"].encode() in events, f"pre panel lacks {host['name']}"
        assert f"hirsel upgrade --version {channel.tag}".encode() in events
    policies = ",".join(headers.get_all("Cache-Control", ()))
    assert "no-store" in {policy.strip() for policy in policies.split(",")}
    print(f"Signed release panel serves {channel.tag if channel.record else 'unavailable'} over SSE")

    headers, hub = get("/docs/")
    assert "Content-Security-Policy" in headers
    assert b'id="sidebar"' in hub and b'id="content"' in hub
    assert b'href="/docs/install/"' in hub and b'href="/docs/quickstart/"' in hub
    assert b'id="cmdk"' in hub
    search_path = re.search(rb'src="(/search\.js\?v=([a-f0-9]{12}))"', hub)
    index_path = re.search(rb'data-index="(/search-index\.json\?v=([a-f0-9]{12}))"', hub)
    assert search_path and index_path, "/docs/ missing versioned search assets"
    _, script = get(search_path[1].decode())
    headers, raw = get(index_path[1].decode())
    assert headers.get_content_type() == "application/json"
    digest = hashlib.sha256(script + raw).hexdigest()[:12].encode()
    assert digest == search_path[2] == index_path[2], "served search assets disagree with the docs hub"
    index = json.loads(raw)
    assert index["v"] == 2 and index["ref"] in ("main", tag), f"unexpected search index ref {index.get('ref')!r}"
    json_page = next(i for i, page in enumerate(index["p"]) if page[0] == "/docs/std/json/")
    assert any(entry[:2] == [json_page, "op-parse"] for entry in index["e"])
    print(f"Docs hub serves CSP, navigation and search index v2 for {index['ref']}")

    home_headers, _ = get("/")
    home_csp = home_headers.get_all("Content-Security-Policy", ())
    assert len(home_csp) == 1 and "connect-src 'self';" in home_csp[0], f"/ sends {len(home_csp)} CSP headers"
    assert "http://" not in home_csp[0] and "https://" not in home_csp[0], "the global CSP names an external origin"
    tour_csp = home_csp[0].replace("connect-src 'self';", "connect-src 'self' https://play.hirsel.ai;")
    for path in ("/tour/", "/tour/1/", "/tour/8/"):
        headers, page = get(path)
        sent = headers.get_all("Content-Security-Policy", ())
        assert sent == [tour_csp], f"{path} must send exactly the Tour CSP once, got {len(sent)}"
        assert b'data-eval="https://play.hirsel.ai/eval"' in page or path == "/tour/", f"{path} lacks the evaluator URL"
    print("Tour pages send one CSP that adds only https://play.hirsel.ai to connect-src")

    served = {}
    for where in (FLY_ORIGIN, base):
        req = Request(where + site_profiler.ROUTE, headers={"User-Agent": "Hirsel-Site-Deploy/1", "Cache-Control": "no-cache"})
        with urlopen(req, timeout=30) as response:
            headers, page = response.headers, response.read()
        assert not site_profiler.problems(page), f"{where}{site_profiler.ROUTE}: {site_profiler.problems(page)}"
        assert headers.get_all("Content-Security-Policy", ()) == [site_profiler.header_policy(page)], f"{where}{site_profiler.ROUTE}: CSP"
        assert headers.get_all("Cache-Control", ()) == [site_profiler.CACHE], f"{where}{site_profiler.ROUTE}: Cache-Control"
        served[where] = page
    assert served[FLY_ORIGIN] == served[base], f"the edge changed {site_profiler.ROUTE}"
    print(f"{site_profiler.ROUTE} serves the viewer unchanged through the edge, under its own policy only")

    headers, guide = get("/docs/install/")
    assert 'rel="alternate"; type="text/markdown"' in headers.get("Link", "")
    assert f"HIRSEL_VERSION={bootstrap}".encode() in guide
    assert b"data-im" in guide and f"tag={qualified}".encode() in guide
    assert b"sha256sum" in guide
    assert b"pending a desktop smoke test" in guide
    css_path = re.search(rb'href="(/site\.css\?v=([a-f0-9]{12}))"', guide)
    assert css_path, "the stylesheet URL carries no content digest, so caches serve stale CSS"
    _, css = get(css_path[1].decode())
    assert hashlib.sha256(css).hexdigest()[:12].encode() == css_path[2], "served site.css disagrees with its digest"
    headers, language = get("/docs/language/")
    assert "Content-Security-Policy" in headers
    assert b"<hirsel-reading-check" in language
    print(f"Install guide pins hosted {bootstrap} and qualified {qualified}, and language guide serves reading checks")

    negotiate(base, "/docs/language/", "/primer.md")
    print("/docs/language/ negotiates HTML and Markdown on Accept in both cache orders")

    for path in ("/404.html", "/docs/nope/"):
        headers, page = get(path, 404)
        assert headers.get("Cache-Control") == "no-store"
        assert headers.get_content_type() == "text/html"
        assert b"<title>Page not found | Hirsel</title>" in page
        content = page[page.index(b"<main"):page.index(b"</main>")]
        assert b'class="nf-art"' in content and b'aria-label="404"' in content, f"{path}: no ram 404 art"
        links = re.findall(rb'<a [^>]*href="([^"]*)"', content)
        assert links == [b"/", b"/docs/"], f"{path}: 404 offers {links}, not just home and the docs"
        assert b"read-end" not in page, f"{path}: 404 still renders the pager and footer"
    print("Explicit and missing docs paths serve the styled no-store 404")

    for path in ("/", "/blog/", "/docs/install/", "/gallery/"):
        _, page = get(path)
        image = re.search(rb'<meta property="og:image" content="(https://[^/"]+)(/[^"]+)"', page)
        assert image, f"{path}: no absolute https og:image, so link unfurls show no card"
        width = re.search(rb'<meta property="og:image:width" content="(\d+)"', page)
        height = re.search(rb'<meta property="og:image:height" content="(\d+)"', page)
        assert width and height, f"{path}: og:image has no declared size"
        assert re.search(rb'<meta name="twitter:card" content="summary_large_image"', page), f"{path}: no twitter:card"
        headers, card = get(image[2].decode())
        assert headers.get_content_type() == "image/png" and card[:8] == b"\x89PNG\r\n\x1a\n", f"{image[2]!r} is not a PNG"
        size = (int.from_bytes(card[16:20], "big"), int.from_bytes(card[20:24], "big"))
        assert size == (int(width[1]), int(height[1])), f"{image[2]!r} is {size}, the head declares {width[1]}x{height[1]}"
    print("Home, blog, docs and gallery name a served PNG social card of the declared size")


def negotiate(base, page, alternate):
    """A negotiated page answers each request with the representation its Accept selects, in
    both orders on fresh edge cache keys, and both representations carry Vary: Accept and the
    page's one cache policy (edges that ignore Vary keep one object per URL)."""
    browser = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    markdown = "text/markdown"

    def fetch(path, accept):
        req = Request(base + path, headers={"User-Agent": "Hirsel-Site-Deploy/1", "Accept": accept})
        with urlopen(req, timeout=30) as response:
            assert response.code == 200, f"{path} returned {response.code}"
            return response.headers, response.read()

    _, direct = fetch(alternate, markdown)
    policies = set()
    for order in ((browser, markdown, browser), (markdown, browser, markdown)):
        path = f"{page}?probe={secrets.token_hex(8)}"
        for accept in order:
            headers, body = fetch(path, accept)
            policies.add(tuple(headers.get_all("Cache-Control") or ()))
            step = f"{path} with Accept: {accept} (cf-cache-status {headers.get('cf-cache-status')})"
            assert "Accept" in [v.strip() for v in headers.get("Vary", "").split(",")], f"{step}: no Vary: Accept"
            if accept == markdown:
                assert headers.get_content_type() == "text/markdown", f"{step}: {headers.get_content_type()}"
                assert body == direct, f"{step}: body differs from {alternate}"
                assert headers.get("Content-Location") == alternate, f"{step}: Content-Location"
            else:
                assert headers.get_content_type() == "text/html", f"{step}: {headers.get_content_type()}"
                assert b"<!doctype html>" in body[:64].lower(), f"{step}: not the HTML page"
    assert len(policies) == 1 and len(next(iter(policies))) == 1, f"{page}: Cache-Control {policies}"


def smoke_galleries(base):
    """Run both live gallery workers and the homepage stage worker against the deployed Wasm, and check the facts each page prints."""
    check = Path(__file__).with_name("gallery_worker_check.mjs")
    subprocess.run(["node", str(check), "--base", base], check=True, timeout=300)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=LIVE)
    base = parser.parse_args().base.rstrip("/")
    smoke(base)
    smoke_galleries(base)
