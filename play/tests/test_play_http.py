#!/usr/bin/env python3
"""Exercise the native local build with the deployment's compiler settings."""
import argparse
import concurrent.futures
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time

PLAY = Path(__file__).resolve().parents[1]
CURRICULUM = json.loads((PLAY / "curriculum.json").read_text())
ORIGIN = "http://localhost:8000"
PREFLIGHT = {
    "Origin": ORIGIN,
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "content-type",
}
POST = {"Content-Type": "application/json; charset=utf-8", "Origin": ORIGIN}
HOST = "127.0.0.1"
PORT = 8080
HEALTH = {"ok": True, "toolchain": CURRICULUM["toolchain"], "curriculum": CURRICULUM["revision"]}
CHAPTERS = CURRICULUM["chapters"]


def connection(peer):
    return http.client.HTTPConnection(HOST, PORT, timeout=9, source_address=(f"127.0.0.{peer}", 0))


def request(method, path, body=None, headers=None, peer=1, **options):
    conn = connection(peer)
    try:
        conn.request(method, path, body, headers or {}, **options)
        response = conn.getresponse()
        raw = response.read()
        assert len(raw) <= 32768
        return response.status, response.headers, json.loads(raw) if raw else None
    finally:
        conn.close()


def payload(chapter, code):
    return json.dumps({"chapter": chapter, "code": code}).encode()


def evaluate(chapter, code, peer):
    return request("POST", "/eval", payload(chapter, code), POST, peer)


def error(result, status, code, *, origin=ORIGIN, preflight=False):
    actual, headers, body = result
    assert (actual, body) == (status, {"ok": False, "error": code}), (actual, body)
    assert headers["Cache-Control"] == "no-store"
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["Access-Control-Allow-Origin"] == origin
    expected_expose = "Retry-After" if origin is not None and not preflight else None
    assert headers["Access-Control-Expose-Headers"] == expected_expose, headers
    return headers


def worker_active(host_pid):
    for children in Path(f"/proc/{host_pid}/task").glob("*/children"):
        try:
            pids = children.read_text().split()
        except FileNotFoundError:
            continue
        for pid in pids:
            try:
                cmd = Path(f"/proc/{pid}/cmdline").read_bytes()
            except FileNotFoundError:
                continue
            if b"\0__evaluate-guest\0" in cmd:
                return True
    return False


def wait_worker(host_pid):
    until = time.monotonic() + 2
    while time.monotonic() < until:
        if worker_active(host_pid):
            return
        time.sleep(0.005)
    raise AssertionError("the occupied-seat request never started its compiler worker")


def check_curriculum():
    for chapter in CHAPTERS:
        ident = chapter["id"]
        for key in ("starter", "solution"):
            status, headers, reply = evaluate(ident, chapter[key], peer=10 + ident)
            assert status == 200 and headers["Access-Control-Allow-Origin"] == ORIGIN, (ident, key, status, reply)
            assert headers["Access-Control-Expose-Headers"] == "Retry-After", (ident, key, headers)
            assert reply["steps_used"] is None and reply["bytes_used"] is None
            assert reply["diagnostics_dropped"] == 0 and reply["duration_ms"] >= 0
            assert reply["engine_receipt"] == {
                "engine": "compiler.evaluate", "toolchain": CURRICULUM["toolchain"],
                "compiler_id": CURRICULUM["compiler_id"], "archive_sha256": CURRICULUM["archive_sha256"],
                "curriculum": CURRICULUM["revision"], "chapter": ident,
                "input": str(chapter["input"]), "step_limit": chapter["step_limit"],
                "byte_limit": chapter["byte_limit"], "guest_grants": 0, "execution": "compiler-worker",
            }
            if key == "starter":
                expected = chapter["starter_result"].copy()
                stage = expected.pop("stage")
                assert not reply["ok"] and reply["stage"] == stage and reply["output"] is None, (ident, reply)
                assert reply["diagnostics"][0] == expected | {"hint": chapter["hint"]}, (ident, reply)
            else:
                assert reply["ok"] and reply["stage"] == "pass", (ident, reply)
                assert reply["output"] == str(chapter["expected_output"]) and reply["diagnostics"] == [], (ident, reply)
    print("16/16 curriculum submissions passed", flush=True)


def check_admission(pid):
    health_status, health_headers, health_body = request("GET", "/health")
    assert (health_status, health_body) == (200, HEALTH)
    assert health_headers["Access-Control-Expose-Headers"] is None
    status, headers, body = request("OPTIONS", "/eval", headers=PREFLIGHT)
    assert status == 204 and body is None and headers["Access-Control-Allow-Origin"] == ORIGIN
    assert headers["Access-Control-Expose-Headers"] is None
    assert set(headers["Vary"].split(", ")) == {"Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers"}
    assert headers["Access-Control-Max-Age"] == "600"
    assert request("OPTIONS", "/eval", headers=PREFLIGHT | {"Origin": "http://127.0.0.1:8000"})[0] == 204
    denied = request("OPTIONS", "/eval", headers=PREFLIGHT | {"Origin": "https://hirsel.ai.evil.invalid"})
    error(denied, 403, "origin_denied", origin=None, preflight=True)
    error(request("OPTIONS", "/eval", headers=PREFLIGHT | {"Access-Control-Request-Headers": "Content-Type, X-Test"}),
          403, "preflight_denied", preflight=True)
    error(request("POST", "/eval", b"{", POST, 30), 400, "bad_json")
    error(request("POST", "/eval", b'{"chapter":1,"code":"x","c\\u006fde":"y"}', POST, 30), 400, "bad_json")
    error(request("POST", "/eval", b'{"chapter":1.0,"code":"x"}', POST, 30), 422, "invalid_chapter")
    error(request("POST", "/eval", b'{"chapter":1,"code":""}', POST, 31), 422, "invalid_source")
    error(request("POST", "/eval", b"x", POST | {"Content-Encoding": "gzip"}), 415, "unsupported_media")
    error(request("POST", "/eval", b"x" * 16385, POST), 413, "body_too_large")
    error(request("POST", "/eval", [b"x" * 8192, b"x" * 8192, b"x"], POST, 31, encode_chunked=True),
          413, "body_too_large")
    chunked = payload(1, CHAPTERS[0]["solution"])
    assert request("POST", "/eval", [chunked[:5], chunked[5:]], POST, 31, encode_chunked=True)[2]["ok"]
    wrong = evaluate(1, "pub fn solve(n: u64) -> u64 { 0 }", 32)[2]
    assert wrong["stage"] == "run" and wrong["output"] == "0" and wrong["diagnostics"][0]["code"] == "TOUR_EXPECTED"
    # Messages are cut to 1024 bytes before escaping; "€" spans bytes 1022-1024, so all of it is dropped.
    kept = '"\\\n\t' + "x" * 1018
    message = json.dumps(kept + "€tail", ensure_ascii=False)
    failed = evaluate(1, f"pub fn solve(n: u64) -> u64 {{ fail({message}) }}", 34)[2]
    assert failed["stage"] == "run" and failed["diagnostics"][0]["message"] == kept, failed
    assert request("PUT", "/eval", headers={"Origin": ORIGIN})[1]["Allow"] == "POST, OPTIONS"
    assert request("GET", "/other")[0] == 404
    assert request("GET", "/health", headers={f"X-Test-{n}": "x" for n in range(32)})[0] == 431
    assert request("GET", "/health", headers={"X-Test": "x" * 8192})[0] == 431
    for attempt in range(4):
        headers = POST | {"Fly-Client-IP": f"192.0.2.{attempt + 1}"}
        error(request("POST", "/eval", b"{", headers, 33), 400, "bad_json")
    headers = error(request("POST", "/eval", b"{", POST | {"Fly-Client-IP": "192.0.2.99"}, 33),
                    429, "rate_limited")
    assert headers["Access-Control-Expose-Headers"] == "Retry-After"
    assert 1 <= int(headers["Retry-After"]) <= 5
    with socket.create_connection((HOST, PORT)) as sock:
        sock.sendall(b"POST /eval HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 4\r\n\r\n{")
        started = time.monotonic()
        response = http.client.HTTPResponse(sock)
        response.begin()
        assert response.status == 408 and 1.5 <= time.monotonic() - started <= 2.8
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        first = pool.submit(evaluate, 1, CHAPTERS[0]["solution"] + "\n// Occupied seat check\n", 40)
        wait_worker(pid)
        assert request("GET", "/health")[::2] == (200, HEALTH)
        headers = error(evaluate(1, CHAPTERS[0]["solution"], 41), 503, "busy")
        assert headers["Retry-After"] == "1"
        assert first.result()[2]["ok"]
    abandoned = connection(42)
    abandoned.request("POST", "/eval", payload(1, CHAPTERS[0]["solution"] + "\n// Disconnect check\n"), POST)
    wait_worker(pid)
    abandoned.close()
    error(evaluate(1, CHAPTERS[0]["solution"], 43), 503, "busy")
    until = time.monotonic() + 6
    while worker_active(pid) and time.monotonic() < until:
        time.sleep(0.01)
    assert not worker_active(pid)
    # The supervisor may still be collecting the exited worker's reply.
    # A busy response is an explicit refusal, so probing the seat cannot repeat an evaluation.
    for peer in range(44, 64):
        result = evaluate(1, CHAPTERS[0]["solution"], peer)
        if result[0] == 200:
            assert result[2]["ok"], result
            break
        error(result, 503, "busy")
        time.sleep(0.05)
    else:
        raise AssertionError("the supervisor did not release its seat after reaping the worker")
    print("HTTP gates passed, including startup, CORS, body and header caps, rate limit, deadline, busy seat and disconnect", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hirsel", type=Path, required=True)
    parser.add_argument("--binary", type=Path, required=True)
    args = parser.parse_args()
    # Read the complete native argument list from the deployment entrypoint.
    dockerfile = (PLAY / "Dockerfile").read_text()
    launch = json.loads(dockerfile.split("ENTRYPOINT ", 1)[1].replace("\\\n", ""))
    with tempfile.TemporaryDirectory(prefix="play-http-") as work:
        env = os.environ | {"HIRSEL_LAUNCH_COMPILER": str(args.hirsel.resolve()), "TMPDIR": work}
        for name in ("CACHE", "CONFIG", "DATA", "STATE"):
            env[f"XDG_{name}_HOME"] = f"{work}/{name.lower()}"
        with tempfile.TemporaryFile() as logs:
            server = subprocess.Popen([str(args.binary.resolve()), *launch[1:]], env=env, stderr=logs)
            try:
                statuses = []
                started = time.monotonic()
                while time.monotonic() - started < 15:
                    if server.poll() is not None:
                        raise AssertionError(f"server exited with {server.returncode}")
                    try:
                        status, _, reply = request("GET", "/health")
                    except ConnectionError:
                        time.sleep(0.02)
                        continue
                    statuses.append(status)
                    if status == 200:
                        assert reply == HEALTH and 503 in statuses, (statuses, reply)
                        break
                    assert reply == {"ok": False, "error": "starting"}, reply
                    time.sleep(0.02)
                else:
                    raise AssertionError("startup self-test did not complete")
                print(f"Local startup readiness took {(time.monotonic() - started) * 1000:.0f} ms", flush=True)
                check_curriculum()
                check_admission(server.pid)
            except Exception:
                logs.seek(0)
                print(logs.read().decode(errors="replace"), end="")
                raise
            finally:
                server.terminate()
                server.wait(timeout=10)


if __name__ == "__main__":
    main()
