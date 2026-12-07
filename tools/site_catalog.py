#!/usr/bin/env python3
"""Run the site with a loopback-only reader for the signed catalog."""

import json
import os
import signal
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

from install_matrix import HOST_LABELS, LiveCatalog, archive_install_command, iso, day


def release_row(channel):
    if channel.record is None:
        return None
    record = channel.record
    hosts = [host["host"] for host in record["hosts"]]
    supported = [host for host in hosts if host in HOST_LABELS]
    try:
        published = iso(record["published_at"])
        published_time = day(record["published_at"])[11:]
    except (ValueError, OverflowError, OSError):
        return None
    return {
        "tag": channel.tag,
        "commit": record["commit"],
        "commit_short": record["commit"][:7],
        "published_iso": published,
        "published_date": published[:10],
        "published_time": published_time,
        "hosts": hosts,
        "host_labels": [HOST_LABELS.get(host, host) for host in hosts],
        "has_record": True,
        "install_command": archive_install_command(
            channel.tag, supported, sums_sha256=record["sums_sha256"].lower(),
        ).rstrip() if supported else "",
        "homebrew": False,
    }


def compatibility(stable, latest):
    def entry(channel):
        if channel.record is None:
            return None
        return {"tag": channel.tag, "sums_sha256": channel.record["sums_sha256"].lower()}

    return {"v": 1, "stable": entry(stable), "latest": entry(latest)}


class CatalogHandler(BaseHTTPRequestHandler):
    timeout = 5

    def do_GET(self):
        reader = self.server.catalog
        if self.path == "/v1":
            body = compatibility(*reader.read_many("stable", "latest"))
        elif self.path in ("/pre", "/stable"):
            latest, selected = reader.read_many("latest", self.path[1:])
            body = {"latest_tag": latest.tag if latest.record else "", "row": release_row(selected)}
        else:
            self.send_error(404)
            return
        data = json.dumps(body, separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_request(self, *args):
        pass


def main():
    with HTTPServer(("127.0.0.1", 0), CatalogHandler) as server:
        server.catalog = LiveCatalog()
        site_env = dict(os.environ, RELEASE_CATALOG_PORT=str(server.server_port))

        def stop(signum, _frame):
            if child is not None:
                child.send_signal(signum)

        child = None
        signal.signal(signal.SIGTERM, stop)
        signal.signal(signal.SIGINT, stop)
        with subprocess.Popen(sys.argv[1:], env=site_env) as child:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            status = child.wait()
    return status if status >= 0 else 128 - status


if __name__ == "__main__":
    sys.exit(main())
