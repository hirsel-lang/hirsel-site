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
cp -R hirsel.hdata curriculum.json src lesson emit "$work/"
cd "$work"
(cd lesson && "$compiler" pack . --offline -o lesson.hpkg)
mv lesson/lesson.hpkg .
(cd emit && "$compiler" build . --offline -o ../tour_emit)
./tour_emit curriculum.json lesson.hpkg src/curriculum.hirsel "${PLAY_LOCAL:-0}"
"$compiler" build --offline --release \
    -o "$output"
