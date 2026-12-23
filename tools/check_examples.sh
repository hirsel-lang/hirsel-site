#!/bin/sh
# The examples the homepage quotes: the hero packages its Verification Loop timings were measured
# on (check and test both, and re-run the Decimal audit against the saved output the page quotes,
# all but the registry's log-status line), and the stage's home-stage package, whose laws
# cut a payment at every byte, as the journal page shows. Run from the repository root with
# `hirsel` on PATH; the deploy workflow and the Dockerfile's local build both run it.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for ex in cli place; do
    (cd "examples/hero/$ex" && hirsel check . --locked && hirsel test . --all --locked --grant Tasks --rerun -j 2)
done
# `audit` reads only fetched packages, and a new machine has none.
(cd examples/hero/audit && hirsel fetch . --locked && hirsel audit . --locked > "$work/audit.txt")
grep -v ': active;' examples/hero/audit-decimal.txt > "$work/audit-saved.txt"
grep -v ': active;' "$work/audit.txt" | diff "$work/audit-saved.txt" -
(cd examples/home-stage && hirsel test . --all --frozen --grant Tasks --rerun -j 2)
