#!/bin/sh
# Rebuild /gallery/js/'s Wasm module and SDK from hirsel-lang/js at the page's pinned commit.
#
#   tools/js_playground_sdk.sh [HIRSEL]
#
# HIRSEL is a Hirsel toolchain at hirsel-lang/hirsel 3dd63a7c or later (default: hirsel on PATH).
# The commit here must match the js Page in tools/site_gallery_pages.py, and the size stated in
# content/gallery/js.md must match the new compute.wasm (site_gallery_pages.py --check says so).
set -eu
COMMIT=d5fe58e5041dd6a7db3fc0e11f8a8f3ef74dd88e
HIRSEL=${1:-hirsel}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
git -C "$WORK" init -q js
git -C "$WORK/js" fetch -q --depth 1 https://github.com/hirsel-lang/js "$COMMIT"
git -C "$WORK/js" checkout -q --detach FETCH_HEAD
(cd "$WORK/js" && "$HIRSEL" sdk ts . --target wasm32 --frozen --output js-sdk && node tools/wasm-smoke.mjs js-sdk)
DEST="$ROOT/content/gallery/js"
rm -rf "$DEST/wasm"
mkdir -p "$DEST/wasm" "$DEST/src"
cp "$WORK/js/js-sdk/"* "$DEST/wasm/"
cp "$WORK/js/js.hirsel" "$WORK/js/cell_types.hirsel" "$DEST/src/"
wc -c "$DEST/wasm/compute.wasm"
