#!/bin/sh
# check.sh ABSOLUTE_HIRSEL_PATH: runs the emitter's laws, then checks the built tour_emit
# against the Python generator's recorded output in fixtures/, compiles its output for
# fixtures/roundtrip.json against roundtrip/laws.hirsel, and checks its refusals.
set -eu

if [ "$#" -ne 1 ]; then
    echo "Usage: check.sh ABSOLUTE_HIRSEL_PATH" >&2
    exit 2
fi
compiler=$1
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R hirsel.hdata emit.hirsel main.hirsel laws.hirsel roundtrip "$work/"
cp fixtures/curriculum.json fixtures/lesson.hpkg fixtures/roundtrip.json "$work/"
cd "$work"
"$compiler" test . --all --offline --test-timeout 300
"$compiler" build . --offline -o tour_emit

fail() {
    echo "check.sh: $1" >&2
    exit 1
}

for mode in 0 1; do
    ./tour_emit curriculum.json lesson.hpkg out.hirsel "$mode"
    cmp out.hirsel "$OLDPWD/fixtures/local$mode.expected" || fail "local mode $mode differs from fixtures/local$mode.expected"
    rm out.hirsel
done

# The generated module compiles and its literals read back as the curriculum's text.
: > empty.hpkg
./tour_emit roundtrip.json empty.hpkg roundtrip/curriculum.hirsel 0
(cd roundtrip && "$compiler" test . --all --offline --test-timeout 300)

# refuses ARGS... STATUS: tour_emit exits STATUS and writes no out.hirsel.
refuses() {
    want=$1
    shift
    set +e
    ./tour_emit "$@" 2> stderr
    got=$?
    set -e
    [ "$got" -eq "$want" ] || fail "tour_emit $* exited $got, not $want"
    [ ! -e out.hirsel ] || fail "tour_emit $* wrote out.hirsel"
    [ -s stderr ] || fail "tour_emit $* said nothing on stderr"
}
refuses 1 curriculum.json lesson.hpkg out.hirsel 2
refuses 1 curriculum.json lesson.hpkg out.hirsel ""
refuses 2 curriculum.json lesson.hpkg out.hirsel
refuses 1 missing.json lesson.hpkg out.hirsel 0
printf 'x' >> lesson.hpkg
refuses 1 curriculum.json lesson.hpkg out.hirsel 0
echo "check.sh: laws pass; both local modes match fixtures; roundtrip compiles; refusals hold"
