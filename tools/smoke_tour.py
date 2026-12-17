#!/usr/bin/env python3
"""Check the live Tour evaluator: /health names the curriculum's toolchain and revision, and chapter
one's solution passes /eval with the expected output and a receipt from that toolchain.

Usage: tools/smoke_tour.py [--origin URL]   (default: the live https://play.hirsel.ai)"""

import argparse
import json
from pathlib import Path
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("--origin", default="https://play.hirsel.ai")
ORIGIN = parser.parse_args().origin.rstrip("/")
curriculum = json.loads((Path(__file__).resolve().parents[1] / "play" / "curriculum.json").read_text())
ch = curriculum["chapters"][0]
with urlopen(f"{ORIGIN}/health", timeout=30) as resp:
    assert resp.status == 200, resp.status
    body = json.loads(resp.read(4096))
    assert body == {
        "ok": True,
        "toolchain": curriculum["toolchain"],
        "curriculum": curriculum["revision"],
    }, body
req = Request(
    f"{ORIGIN}/eval",
    data=json.dumps({"chapter": ch["id"], "code": ch["solution"]}).encode(),
    headers={
        "Content-Type": "application/json; charset=utf-8",
        "Origin": "https://hirsel.ai",
    },
    method="POST",
)
with urlopen(req, timeout=30) as resp:
    assert resp.status == 200, resp.status
    body = json.loads(resp.read(8192))
    assert body.get("ok") is True and body.get("stage") == "pass", body
    assert body.get("output") == str(ch["expected_output"]) and body.get("diagnostics") == [], body
    assert body.get("engine_receipt", {}).get("toolchain") == curriculum["toolchain"], body
print(f"{ORIGIN}: health and chapter {ch['id']} evaluation match curriculum {curriculum['revision']}")
