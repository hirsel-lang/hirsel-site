"""The "Inspect this server" Authority Card, read from this server's own hirsel.hcfg and hirsel.lock.

Nothing on the card is written by hand: the grants are the program block's grant list, the
refused kinds follow from those grants by rule, and each dependency row carries the version and
content root its lockfile pins. A config this reader cannot parse fails the build.
"""

from __future__ import annotations

import ipaddress
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Each refused kind and the grant kinds that would reach it.
REFUSED_RULES = (
    ("Filesystem Write", {"Dir", "ScopedDir"}),
    ("Subprocess Exec", {"Exec"}),
    ("Host Secrets", {"Secret", "SecretFile", "Cred"}),
    ("Foreign / FFI", {"Foreign"}),
)
LOOPBACK = ipaddress.ip_network("127.0.0.0/8")
PURPOSE = {
    "Clock": "monotonic and wall time",
    "Tasks": "spawn tasks inside its own budgets",
    "Process": "SIGTERM and SIGINT, for a graceful stop",
    "Stderr": "log lines",
}


class XrayError(ValueError):
    pass


def strip_comments(text: str) -> str:
    out = []
    for line in text.splitlines():
        quoted = False
        for i, ch in enumerate(line):
            if ch == '"' and (i == 0 or line[i - 1] != "\\"):
                quoted = not quoted
            elif not quoted and line.startswith("//", i):
                line = line[:i]
                break
        out.append(line)
    return "\n".join(out)


def enclosed(text: str, open_at: int) -> str:
    """The text inside the bracket that opens at `open_at`, up to its matching close."""
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack = [pairs[text[open_at]]]
    quoted = False
    for i in range(open_at + 1, len(text)):
        ch = text[i]
        if quoted:
            if ch == '"' and text[i - 1] != "\\":
                quoted = False
        elif ch == '"':
            quoted = True
        elif ch in pairs:
            stack.append(pairs[ch])
        elif ch in ")]}":
            if ch != stack.pop():
                raise XrayError(f"unbalanced {ch!r} at offset {i}")
            if not stack:
                return text[open_at + 1 : i]
    raise XrayError(f"unclosed bracket at offset {open_at}")


def split_top(body: str) -> list[str]:
    """`body` split at commas outside any bracket or string, empty items dropped."""
    items, cur, depth, quoted = [], [], 0, False
    for i, ch in enumerate(body):
        if quoted:
            quoted = not (ch == '"' and body[i - 1] != "\\")
        elif ch == '"':
            quoted = True
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        elif ch == "," and depth == 0:
            items.append("".join(cur).strip())
            cur = []
            continue
        cur.append(ch)
    items.append("".join(cur).strip())
    return [item for item in items if item]


def section(text: str, label: str, after: int = 0) -> tuple[str, int]:
    """The bracketed body that follows `label` (which ends in its opening bracket)."""
    at = text.find(label, after)
    if at == -1:
        raise XrayError(f"no {label!r}")
    open_at = at + len(label) - 1
    return enclosed(text, open_at), open_at


def field(item: str, name: str) -> str | None:
    m = re.search(rf'\b{name}:\s*("(?:[^"\\]|\\.)*"|\d+)', item)
    return m[1].strip('"') if m else None


def grant(item: str) -> tuple[str, str, int]:
    """(kind, detail, outbound rules) for one grant expression."""
    m = re.fullmatch(r"([A-Za-z]+)(?:\((.*)\))?", item, re.S)
    if m is None:
        raise XrayError(f"unreadable grant {item!r}")
    kind, args = m[1], (m[2] or "").strip()
    if kind == "Net":
        n = re.fullmatch(r"(Listen|Connect)\((.*)\)", args, re.S)
        if n is None:
            raise XrayError(f"unreadable Net grant {item!r}")
        cidr, first, last = field(n[2], "cidr"), field(n[2], "first_port"), field(n[2], "last_port")
        if cidr is None or first is None or last is None:
            raise XrayError(f"Net grant without cidr and ports: {item!r}")
        net = ipaddress.ip_network(cidr, strict=False)
        ports = f"ports {first}-{last}" if first != last else f"port {first}"
        if n[1] == "Listen":
            where = "any IPv4 address" if str(net) == "0.0.0.0/0" else cidr
            return "Net Listen", f"{where}, {ports}", 0
        inside = net.version == 4 and net.subnet_of(LOOPBACK)
        return "Net Connect", f"{cidr}{' (loopback only)' if inside else ''}, {ports}", 0 if inside else 1
    if kind in ("Dir", "ReadOnlyDir", "ScopedDir"):
        path = re.findall(r'"((?:[^"\\]|\\.)*)"', args)
        mode = "read only" if kind == "ReadOnlyDir" else "read and write"
        return kind, f"{', '.join(path) or args} ({mode})", 0
    if kind == "Env":
        names = re.findall(r'"((?:[^"\\]|\\.)*)"', args)
        return kind, ", ".join(names) + " only", 0
    return kind, PURPOSE.get(kind, args), 0


def lock_versions(lock: str) -> dict[str, tuple[str, str]]:
    """package@major -> (version, root) for every published lock row."""
    out = {}
    for m in re.finditer(r'\("([^"]+@\d+)", LockRow\(\s*kind: Published\((.*?)\),\s*edges:', lock, re.S):
        version, root = field(m[2], "version"), field(m[2], "root")
        if version and root:
            out[m[1]] = (version, root)
    return out


def dependency(item: str, versions: dict[str, tuple[str, str]]) -> dict:
    row = split_top(enclosed(item, 0))
    if len(row) != 2:
        raise XrayError(f"unreadable dependency row {item[:60]!r}")
    spec = row[1]
    package, major = field(spec, "package"), field(spec, "major")
    if package is None or major is None:
        raise XrayError(f"dependency without package and major: {item[:60]!r}")
    at = spec.find("authority:")
    if at == -1:
        raise XrayError(f"dependency {package} sets no authority ceiling")
    authority = [a.split("(")[0] for a in split_top(enclosed(spec, spec.index("[", at)))]
    name = f"{package}@{major}"
    if spec.startswith("Toolchain"):
        return {"name": name, "version": "toolchain", "root": "", "authority": authority}
    root = field(spec, "root")
    pinned = versions.get(name)
    if root is None or pinned is None or pinned[1] != root:
        raise XrayError(f"{name}: hirsel.lock does not pin the root hirsel.hcfg names")
    return {"name": name, "version": pinned[0], "root": root, "authority": authority}


def site_commit() -> str:
    sha = os.environ.get("SITE_SHA", "").strip()
    if not sha and (ROOT / ".git").exists():
        proc = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "HEAD"], capture_output=True, text=True)
        sha = proc.stdout.strip() if proc.returncode == 0 else ""
    return sha[:12]


def card(hcfg_text: str, lock_text: str, build: str = "") -> dict:
    """The typed `model.Xray` for one config and its lockfile."""
    text = strip_comments(hcfg_text)
    program, at = section(text, "program: Some(Program(")
    grants_body, _ = section(program, "grants: Some([")
    grants, outbound, kinds = [], 0, set()
    for item in split_top(grants_body):
        kind, detail, out = grant(item)
        grants.append({"kind": kind, "detail": detail})
        kinds.add(kind.split()[0])
        outbound += out
    refused = ([] if outbound else ["Outbound Internet"]) + [name for name, reach in REFUSED_RULES if not kinds & reach]
    deps_body, _ = section(text, "dependencies: [")
    versions = lock_versions(lock_text)
    deps = [dependency(item, versions) for item in split_top(deps_body)]
    return {"grants": grants, "refused": refused, "outbound": outbound, "deps": deps, "build": build}


def load() -> dict:
    try:
        return card(
            (ROOT / "hirsel.hcfg").read_text(encoding="utf-8"),
            (ROOT / "hirsel.lock").read_text(encoding="utf-8"),
            site_commit(),
        )
    except (OSError, XrayError, ValueError) as e:
        raise SystemExit(f"site_xray: cannot read the server's authority card: {e}") from None


if __name__ == "__main__":
    import json

    print(json.dumps(load(), indent=2))
