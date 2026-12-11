#!/bin/sh
set -eu

if [ "$#" -ne 2 ]; then
    echo "Usage: build.sh ABSOLUTE_HIRSEL_PATH ABSOLUTE_OUTPUT_PATH" >&2
    exit 2
fi
compiler=$1
output=$2
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R hirsel.hcfg src lesson "$work/"
cd "$work"
"$compiler" pack lesson --offline -o lesson.hpkg
python3 - "$OLDPWD/curriculum.json" "${PLAY_LOCAL:-0}" <<'PY'
import hashlib
import json
from pathlib import Path
import sys

curriculum = json.loads(Path(sys.argv[1]).read_text())
archive = Path("lesson.hpkg").read_bytes()
assert hashlib.sha256(archive).hexdigest() == curriculum["archive_sha256"]
assert [chapter["id"] for chapter in curriculum["chapters"]] == list(range(1, 9))
assert sys.argv[2] in ("0", "1")

def literal(value):
    return json.dumps(value, ensure_ascii=False)

def chapter_row(chapter):
    fields = dict(input="input", expected="expected_output", steps="step_limit", room="byte_limit")
    numbers = ", ".join(f"{name}: {chapter[field]}" for name, field in fields.items())
    texts = ", ".join(f"{field}: {literal(chapter[field])}" for field in ("starter", "hint"))
    code = literal(chapter["starter_result"]["code"])
    return f"        {chapter['id']} => Some(Chapter({numbers}, {texts}, starter_code: {code})),"

metadata = "\n".join(
    f"pub const {key.upper()}: String = {literal(curriculum[key])}"
    for key in ("toolchain", "revision", "compiler_id", "archive_sha256")
)
rows = "\n".join(chapter_row(chapter) for chapter in curriculum["chapters"])
encoded = "".join(f"\\x{byte:02x}" for byte in archive)
Path("src/curriculum.hirsel").write_text(f"""
{metadata}
pub const LOCAL: bool = {"true" if sys.argv[2] == "1" else "false"}

pub type Chapter: send {{
    input: u64,
    expected: u64,
    steps: u64,
    room: u64,
    starter: String,
    hint: String,
    starter_code: String
}}

pub fn archive() -> Bytes {{ b"{encoded}" }}
pub fn self_test_source() -> String {{ {literal(curriculum["chapters"][0]["solution"])} }}

pub fn chapter(id: u64) -> Option[Chapter] {{
    match id {{
{rows}
        _ => None,
    }}
}}
""".lstrip())
PY
"$compiler" build --offline --release -o "$output"
