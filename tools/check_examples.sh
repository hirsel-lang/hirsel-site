#!/bin/sh
# The examples the homepage quotes: the hero packages its Verification Loop timings were measured
# on (check and test both, and re-run the Decimal audit against the saved output the page quotes,
# all but the registry's log-status line), and the stage's home-stage package, whose native laws
# replay the seed-42 cuts its Wasm build runs in the browser. Run from the repository root with
# `hirsel` on PATH; the deploy workflow and the Dockerfile's local build both run it.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for ex in cli place; do
    (cd "examples/hero/$ex" && hirsel check --locked && hirsel test --locked --rerun -j 2)
done
(cd examples/hero/audit && hirsel audit --locked > "$work/audit.txt")
grep -v ': active;' examples/hero/audit-decimal.txt > "$work/audit-saved.txt"
grep -v ': active;' "$work/audit.txt" | diff "$work/audit-saved.txt" -
(cd examples/home-stage && hirsel test --frozen --seed 42 --rerun -j 2 --store "$work/home-stage-store")
