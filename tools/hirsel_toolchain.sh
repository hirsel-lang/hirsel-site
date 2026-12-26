#!/bin/sh
# Installs the Hirsel release pinned in releases/hirsel-toolchain.
#
#   hirsel_toolchain.sh key               print the cache key part: <release>-<target>-<sha256>
#   hirsel_toolchain.sh fetch DIR         download the archive into DIR unless it is already there
#                                         (a cache hit), then verify it against the release's freshly
#                                         downloaded SHA256SUMS and against the pinned digest
#   hirsel_toolchain.sh extract DIR OUT   verify as fetch does, then unpack into OUT
set -eu

pin="$(dirname "$0")/../releases/hirsel-toolchain"
HIRSEL_RELEASE=$(sed -n 's/^HIRSEL_RELEASE=//p' "$pin")
HIRSEL_RELEASE_SHA256=$(sed -n 's/^HIRSEL_RELEASE_SHA256=//p' "$pin")
HIRSEL_EXECUTABLE_SHA256=$(sed -n 's/^HIRSEL_EXECUTABLE_SHA256=//p' "$pin")
target=x86_64-unknown-linux-gnu
base="https://github.com/hirsel-lang/hirsel/releases/download/${HIRSEL_RELEASE}"
case $HIRSEL_RELEASE in
    v[0-9]*)
        archive="hirsel-${HIRSEL_RELEASE}-${target}.tar.gz" ;;
    bootstrap-[0-9a-f]*)
        case ${HIRSEL_RELEASE#bootstrap-} in
            *[!0-9a-f]*|'') echo "hirsel_toolchain: bad HIRSEL_RELEASE in $pin" >&2; exit 1 ;;
        esac
        archive="hirsel-seed-${target}.tar.gz"
        [ -n "$HIRSEL_EXECUTABLE_SHA256" ] || { echo "hirsel_toolchain: missing HIRSEL_EXECUTABLE_SHA256 in $pin" >&2; exit 1; } ;;
    *)
        echo "hirsel_toolchain: bad HIRSEL_RELEASE in $pin" >&2; exit 1 ;;
esac
case $HIRSEL_RELEASE_SHA256 in *[!0-9a-f]*|'') echo "hirsel_toolchain: bad HIRSEL_RELEASE_SHA256 in $pin" >&2; exit 1 ;; esac
[ ${#HIRSEL_RELEASE_SHA256} -eq 64 ] || { echo "hirsel_toolchain: bad HIRSEL_RELEASE_SHA256 in $pin" >&2; exit 1; }
if [ -n "$HIRSEL_EXECUTABLE_SHA256" ]; then
    case $HIRSEL_EXECUTABLE_SHA256 in *[!0-9a-f]*) echo "hirsel_toolchain: bad HIRSEL_EXECUTABLE_SHA256 in $pin" >&2; exit 1 ;; esac
    [ ${#HIRSEL_EXECUTABLE_SHA256} -eq 64 ] || { echo "hirsel_toolchain: bad HIRSEL_EXECUTABLE_SHA256 in $pin" >&2; exit 1; }
fi

get() { curl --proto '=https' --tlsv1.2 --retry 3 --retry-all-errors -fsSL "$base/$1" -o "$2"; }

fetch() {
    mkdir -p "$1"
    if [ -f "$1/$archive" ]; then
        echo "hirsel_toolchain: reusing cached $archive" >&2
    else
        get "$archive" "$1/$archive.part"
        mv "$1/$archive.part" "$1/$archive"
    fi
    get SHA256SUMS "$1/SHA256SUMS"
    (cd "$1" && grep " ${archive}\$" SHA256SUMS | sha256sum --check --strict)
    echo "${HIRSEL_RELEASE_SHA256}  $1/$archive" | sha256sum --check --strict
}

case ${1:-} in
key)
    [ $# -eq 1 ] || exit 2
    if [ -n "$HIRSEL_EXECUTABLE_SHA256" ]; then
        echo "${HIRSEL_RELEASE}-${target}-${HIRSEL_RELEASE_SHA256}-${HIRSEL_EXECUTABLE_SHA256}"
    else
        echo "${HIRSEL_RELEASE}-${target}-${HIRSEL_RELEASE_SHA256}"
    fi ;;
fetch)
    [ $# -eq 2 ] || exit 2
    fetch "$2" ;;
extract)
    [ $# -eq 3 ] || exit 2
    fetch "$2"
    mkdir -p "$3"
    tar -xzf "$2/$archive" -C "$3"
    if [ -n "$HIRSEL_EXECUTABLE_SHA256" ]; then
        echo "${HIRSEL_EXECUTABLE_SHA256}  $3/hirsel" | sha256sum --check --strict
    fi
    # Seeds unpack 0700/0400; runtime images run as nobody and Exec refuses writable images.
    chmod -R a+rX,go-w "$3"
    chmod 555 "$3/hirsel"
    "$3/hirsel" --version | sed -n '1p' ;;
*)
    echo "usage: hirsel_toolchain.sh key | fetch DIR | extract DIR OUT" >&2
    exit 2 ;;
esac
