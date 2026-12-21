#!/bin/sh
# server prepares the native site compiler and dependency archives from releases/server-toolchain.
# The remaining commands install the packaged tools pinned in releases/hirsel-toolchain.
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
target=x86_64-unknown-linux-gnu
archive="hirsel-${HIRSEL_RELEASE}-${target}.tar.gz"
base="https://github.com/hirsel-lang/hirsel/releases/download/${HIRSEL_RELEASE}"
case $HIRSEL_RELEASE in v[0-9]*) ;; *) echo "hirsel_toolchain: bad HIRSEL_RELEASE in $pin" >&2; exit 1 ;; esac
case $HIRSEL_RELEASE_SHA256 in *[!0-9a-f]*|'') echo "hirsel_toolchain: bad HIRSEL_RELEASE_SHA256 in $pin" >&2; exit 1 ;; esac
[ ${#HIRSEL_RELEASE_SHA256} -eq 64 ] || { echo "hirsel_toolchain: bad HIRSEL_RELEASE_SHA256 in $pin" >&2; exit 1; }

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

server_source() {
    git init --quiet "$1"
    git -C "$1" fetch --quiet --depth 1 "https://github.com/hirsel-lang/$1" "$2"
    git -C "$1" checkout --quiet --detach "$2"
}

server() (
    . ./releases/server-toolchain
    mkdir -p .hirsel-core
    cd .hirsel-core
    dest=$PWD
    base="https://github.com/hirsel-lang/hirsel/releases/download/$SEED"
    seed_archive="$SEED-$target.tar.gz"
    if [ ! -f "$seed_archive" ]; then
        get "hirsel-seed-$target.tar.gz" "$seed_archive.part"
        mv "$seed_archive.part" "$seed_archive"
    fi
    echo "$ARCHIVE_SHA256  $seed_archive" | sha256sum --check --strict
    work=$(mktemp -d)
    trap 'rm -rf "$work"' EXIT
    tar -xzf "$seed_archive" -C "$work"
    echo "$HIRSEL_SHA256  $work/hirsel" | sha256sum --check --strict
    "$work/hirsel" --version
    cd "$work"
    server_source mime "$MIME_REV"
    server_source html "$HTML_REV"
    server_source datastar "$DATASTAR_REV"
    ./hirsel pack mime --frozen -o mime.hpkg
    ./hirsel pack html --frozen -o html.hpkg
    cp html.hpkg datastar/
    html_root=$(sed -n '/package: "hirsel.ai\/html"/,/locator:/s/.*root: "sha256:\([a-f0-9]*\)".*/\1/p' "$dest/../hirsel.hdata")
    test "${#html_root}" -eq 64
    # Datastar's public revision still identifies HTML by Git. Bind the same
    # HTML archive as the site before packing the otherwise unchanged sources.
    sed -e '/locator: Git(/,/^                ),/c\                locator: Archive("html.hpkg"),' \
        -e "s/2de0790f1fe7a564effaf9a2bc7427bf8efec762f87a3991d7844cdbc9d811e5/$html_root/" \
        datastar/hirsel.hcfg >datastar/hirsel.hdata
    ./hirsel lock datastar --offline
    ./hirsel pack datastar --frozen -o datastar.hpkg
    cd "$dest"
    rm -rf seed
    mkdir seed
    cp -R "$work/hirsel" "$work/toolchain" "$work/core-packages" seed/
    cp "$work/"*.hpkg .
)

case ${1:-} in
server)
    [ $# -eq 1 ] || exit 2
    server ;;
key)
    [ $# -eq 1 ] || exit 2
    echo "${HIRSEL_RELEASE}-${target}-${HIRSEL_RELEASE_SHA256}" ;;
fetch)
    [ $# -eq 2 ] || exit 2
    fetch "$2" ;;
extract)
    [ $# -eq 3 ] || exit 2
    fetch "$2"
    mkdir -p "$3"
    tar -xzf "$2/$archive" -C "$3"
    test -x "$3/hirsel"
    "$3/hirsel" --version | sed -n '1p' ;;
*)
    echo "usage: hirsel_toolchain.sh key | fetch DIR | extract DIR OUT | server" >&2
    exit 2 ;;
esac
